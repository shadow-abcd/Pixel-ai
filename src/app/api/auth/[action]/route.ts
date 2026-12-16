import { and, eq, gte, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, usageEvents, users } from "@/db/schema";
import {
  cleanEmail,
  clientIp,
  clearSessionCookie,
  createSession,
  currentSessionToken,
  digestToken,
  enforceKeyRateLimit,
  getAuthedUser,
  hashPassword,
  loginLocked,
  newOpaqueToken,
  publicUser,
  revokeAllUserSessions,
  revokeCurrentSession,
  sendTransactionalEmail,
  signupResponse,
  verifyPassword,
} from "@/lib/auth";
import { appOrigin, hasEmailDelivery } from "@/lib/env";

export const dynamic = "force-dynamic";

const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validPassword = (value: unknown): value is string => typeof value === "string" && value.length >= 10 && value.length <= 200;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);

// One scrypt hash, computed once per process, so unknown-account logins take
// the same CPU path as real ones without paying scrypt on every request.
let unknownAccountHash: string | null = null;
function getUnknownAccountHash() {
  unknownAccountHash ??= hashPassword("Pixel_ai_unknown_account_constant_time_check");
  return unknownAccountHash;
}

type RouteContext = { params: Promise<{ action: string }> };

function originAllowed(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    return !host || parsed.host === host;
  } catch {
    return false;
  }
}

export async function GET(_request: Request, context: RouteContext) {
  const { action } = await context.params;
  if (action === "me") {
    const user = await getAuthedUser();
    if (!user) return Response.json({ user: null }, { status: 401 });
    const activeSessions = await db
      .select({ id: sessions.id, createdAt: sessions.createdAt, userAgent: sessions.userAgent })
      .from(sessions)
      .where(and(eq(sessions.userId, user.id), sql`${sessions.revokedAt} is null`, gt(sessions.expiresAt, new Date())))
      .orderBy(sessions.createdAt);
    return Response.json({ user, sessions: activeSessions });
  }
  if (action === "verify-email") {
    const token = new URL(_request.url).searchParams.get("token") || "";
    if (!token) return Response.json({ error: "Verification link is missing its token." }, { status: 400 });
    // GET never consumes the token: mail scanners prefetch links, and burning
    // the single-use token would break verification for the real user. The
    // confirmation page POSTs to complete verification.
    return Response.redirect(`${appOrigin()}/verify-email?token=${encodeURIComponent(token)}`, 303);
  }
  return Response.json({ error: "Not found." }, { status: 404 });
}

export async function POST(request: Request, context: RouteContext) {
  const { action } = await context.params;
  if (!originAllowed(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  // Per-IP throttle on every state-changing auth action (login brute force,
  // signup floods, password-reset spam): 30 attempts/minute.
  if (!(await enforceKeyRateLimit(`auth-ip:${clientIp(request)}`, 30))) {
    return Response.json({ error: "Too many attempts from this device. Wait a minute and try again." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  if (action === "signup") {
    const email = cleanEmail(body.email);
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    if (!validEmail.test(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    if (!name) return Response.json({ error: "Enter your name." }, { status: 400 });
    if (!validPassword(body.password)) return Response.json({ error: "Use a password with at least 10 characters." }, { status: 400 });
    // Hash before the existence check so both paths pay the same scrypt cost.
    const passwordHash = hashPassword(body.password);
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length) {
      // Never disclose whether an account exists (signup enumeration). Reply
      // exactly like a fresh signup and notify the real owner instead.
      const notified = await sendTransactionalEmail(email, "You already have a Pixel_ai account",
        `<p>Hi ${escapeHtml(name)},</p><p>Someone tried to create a Pixel_ai account with this address, but it is already registered. If that was you, just sign in — or reset your password if you have forgotten it.</p><p><a href="${appOrigin()}/login">Sign in</a> · <a href="${appOrigin()}/forgot-password">Reset password</a></p>`).catch(() => false);
      return Response.json(signupResponse(notified ? "sent" : "not_configured"), { status: 201 });
    }

    const token = newOpaqueToken();
    try {
      const [created] = await db.insert(users).values({
        email,
        name,
        passwordHash,
        emailTokenHash: digestToken(token),
        emailTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      }).returning();
      const verifyUrl = `${appOrigin()}/verify-email?token=${encodeURIComponent(token)}`;
      const emailed = await sendTransactionalEmail(email, "Confirm your Pixel_ai email", `<p>Hi ${escapeHtml(name)},</p><p>Confirm your address to secure your Pixel_ai account.</p><p><a href="${verifyUrl}">Verify my email</a></p><p>This link expires in 24 hours.</p>`).catch(() => false);
      await createSession(created.id, request.headers.get("user-agent"));
      // Same body as the existing-email path (anti-enumeration); the dev-only
      // verificationUrl is layered on top and never changes `user`.
      return Response.json({
        ...signupResponse(emailed ? "sent" : "not_configured"),
        ...(!emailed && process.env.NODE_ENV !== "production" ? { verificationUrl: verifyUrl } : {}),
      }, { status: 201 });
    } catch (error) {
      console.error("Sign up failed", error);
      return Response.json({ error: "Your account could not be created. Please retry." }, { status: 500 });
    }
  }

  if (action === "login") {
    const email = cleanEmail(body.email);
    const ip = clientIp(request);
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const since = new Date(Date.now() - 15 * 60 * 1000);
    let locked = false;
    if (user) {
      const failures = await db
        .select({ metadata: usageEvents.metadata })
        .from(usageEvents)
        .where(and(eq(usageEvents.userId, user.id), eq(usageEvents.kind, "login_failure"), gte(usageEvents.createdAt, since)));
      // Lock only the failing IP (10 attempts) with a higher global backstop
      // (50) for distributed attempts, so a stranger burning passwords cannot
      // lock the account owner out of their own account.
      locked = loginLocked(failures, ip);
    }
    const passwordValid = typeof body.password === "string" && verifyPassword(body.password, user?.passwordHash || getUnknownAccountHash());
    if (!user || locked || !passwordValid) {
      if (user && !locked) await db.insert(usageEvents).values({ userId: user.id, kind: "login_failure", units: 1, metadata: { at: new Date().toISOString(), ip } });
      return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    // A successful login clears old failures so past typos cannot lock the
    // account later in the same window.
    await db.delete(usageEvents).where(and(eq(usageEvents.userId, user.id), eq(usageEvents.kind, "login_failure")));
    await createSession(user.id, request.headers.get("user-agent"));
    return Response.json({ user: publicUser(user) });
  }

  if (action === "logout") {
    await revokeCurrentSession();
    return Response.json({ ok: true });
  }

  if (action === "logout-all") {
    const user = await getAuthedUser();
    if (!user) return Response.json({ error: "Sign in to continue." }, { status: 401 });
    await revokeAllUserSessions(user.id);
    return Response.json({ ok: true });
  }

  if (action === "verify-email") {
    const token = typeof body.token === "string" ? body.token : "";
    if (!token) return Response.json({ error: "Verification link is missing its token." }, { status: 400 });
    const [user] = await db.select().from(users).where(and(eq(users.emailTokenHash, digestToken(token)), gt(users.emailTokenExpiresAt, new Date()))).limit(1);
    if (!user) return Response.json({ error: "That verification link has expired or was already used. If your address is already verified, sign in instead." }, { status: 400 });
    await db.update(users).set({ verifiedAt: new Date(), emailTokenHash: null, emailTokenExpiresAt: null, updatedAt: new Date() }).where(eq(users.id, user.id));
    return Response.json({ ok: true, verified: true });
  }

  if (action === "forgot-password") {
    const email = cleanEmail(body.email);
    const [user] = email ? await db.select().from(users).where(eq(users.email, email)).limit(1) : [];
    const responseBody: Record<string, unknown> = { ok: true, message: "If an account exists, a reset link will be sent." };
    if (user) {
      const token = newOpaqueToken();
      await db.update(users).set({ resetTokenHash: digestToken(token), resetTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000), updatedAt: new Date() }).where(eq(users.id, user.id));
      const resetUrl = `${appOrigin()}/reset-password?token=${encodeURIComponent(token)}`;
      const delivered = await sendTransactionalEmail(user.email, "Reset your Pixel_ai password", `<p>Hi ${escapeHtml(user.name)},</p><p>Reset your password within 30 minutes.</p><p><a href="${resetUrl}">Reset password</a></p>`).catch(() => false);
      if (!delivered && process.env.NODE_ENV !== "production") responseBody.resetUrl = resetUrl;
      if (!delivered && hasEmailDelivery) responseBody.message = "Email delivery failed. Please retry or contact support.";
    }
    return Response.json(responseBody);
  }

  if (action === "reset-password") {
    const token = typeof body.token === "string" ? body.token : "";
    if (!token || !validPassword(body.password)) return Response.json({ error: "Provide a valid reset link and a password of at least 10 characters." }, { status: 400 });
    const [user] = await db.select().from(users).where(and(eq(users.resetTokenHash, digestToken(token)), gt(users.resetTokenExpiresAt, new Date()))).limit(1);
    if (!user) return Response.json({ error: "That reset link has expired or was already used. Request a new one." }, { status: 400 });
    await db.update(users).set({ passwordHash: hashPassword(body.password), resetTokenHash: null, resetTokenExpiresAt: null, updatedAt: new Date() }).where(eq(users.id, user.id));
    await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, user.id), sql`${sessions.revokedAt} is null`));
    await clearSessionCookie();
    return Response.json({ ok: true, message: "Password updated. Sign in with your new password." });
  }

  return Response.json({ error: "Not found." }, { status: 404 });
}
