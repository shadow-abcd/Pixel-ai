import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, gte, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions, usageEvents, users } from "@/db/schema";

export const SESSION_COOKIE = "pixel_ai_session";
const SESSION_DAYS = 30;
const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  verified: boolean;
  settings: Record<string, unknown>;
  createdAt: Date;
};

export function cleanEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
}

export function publicUser(user: typeof users.$inferSelect): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    verified: Boolean(user.verifiedAt),
    settings: user.settings ?? {},
    createdAt: user.createdAt,
  };
}

export function digestToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64, scryptOptions).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [scheme, salt, expected] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !expected || !/^[\da-f]{128}$/i.test(expected)) return false;
  const actual = scryptSync(password, salt, 64, scryptOptions);
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

export async function createSession(userId: string, userAgent: string | null) {
  const token = newOpaqueToken();
  await db.insert(sessions).values({
    userId,
    tokenHash: digestToken(token),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
    userAgent: userAgent?.slice(0, 500) ?? null,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function currentSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function getAuthedUser(): Promise<PublicUser | null> {
  const token = await currentSessionToken();
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, digestToken(token)),
        sql`${sessions.revokedAt} is null`,
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return rows[0] ? publicUser(rows[0].user) : null;
}

export async function revokeCurrentSession() {
  const token = await currentSessionToken();
  if (token) await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, digestToken(token)));
  await clearSessionCookie();
}

export async function revokeAllUserSessions(userId: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, userId), sql`${sessions.revokedAt} is null`));
  await clearSessionCookie();
}

export async function enforceRateLimit(userId: string, maxPerMinute = 90) {
  const since = new Date(Date.now() - 60_000);
  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), eq(usageEvents.kind, "api_request"), gte(usageEvents.createdAt, since)));
  if ((result[0]?.count ?? 0) >= maxPerMinute) return false;
  await db.insert(usageEvents).values({ userId, kind: "api_request", units: 1 });
  return true;
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function sendTransactionalEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
    signal: AbortSignal.timeout(12_000),
  });
  return response.ok;
}
