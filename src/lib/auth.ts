import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { rateLimits, sessions, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";

export { hashPassword, verifyPassword } from "@/lib/password";

export const SESSION_COOKIE = "pixel_ai_session";
const SESSION_DAYS = 30;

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

// Fixed 60-second windows aligned to the clock so concurrent requests roll
// over together.
export function currentWindowStart(now = Date.now()) {
  return new Date(Math.floor(now / 60_000) * 60_000);
}

// Atomic fixed-window counter: a single upsert into rate_limits (one row per
// key, forever). This replaces the old check-then-insert against usage_events,
// which raced under concurrency and wrote one table row per API request.
export async function enforceKeyRateLimit(key: string, maxPerMinute = 90): Promise<boolean> {
  const windowStart = currentWindowStart();
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.windowStart} < ${windowStart} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${rateLimits.windowStart} < ${windowStart} then ${windowStart} else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= maxPerMinute;
}

export async function enforceRateLimit(userId: string, maxPerMinute = 90) {
  return enforceKeyRateLimit(`user:${userId}`, maxPerMinute);
}

// Login lockout: only the failing IP locks after LOGIN_LOCK_PER_IP recent
// failures, with LOGIN_LOCK_GLOBAL as the distributed-attack backstop, so a
// stranger burning passwords cannot lock the owner out of their own account.
// Pure decision over already-fetched `login_failure` rows.
export const LOGIN_LOCK_PER_IP = 10;
export const LOGIN_LOCK_GLOBAL = 50;

export function loginLocked(failures: Array<{ metadata?: unknown }>, ip: string): boolean {
  const ipOf = (failure: { metadata?: unknown }) =>
    typeof failure.metadata === "object" && failure.metadata !== null
      ? (failure.metadata as { ip?: unknown }).ip
      : undefined;
  return failures.filter((failure) => ipOf(failure) === ip).length >= LOGIN_LOCK_PER_IP
    || failures.length >= LOGIN_LOCK_GLOBAL;
}

// Anti-enumeration signup body: the existing-email path and a fresh account
// both return this exact 201 payload — the real distinction happens
// out-of-band (owner-notice email vs verification email). A fresh signup is
// logged in by the session cookie, not by anything in the body.
export function signupResponse(emailVerification: "sent" | "not_configured") {
  return { user: null, emailVerification } as const;
}

// Best-effort client IP for auth throttling. Behind Vercel/a proxy the first
// X-Forwarded-Host hop is the real client; self-hosted deployments without a
// proxy may see a spoofable header, so this is a throttle hint, not identity.
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "";
  return candidate.slice(0, 64) || "unknown";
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
