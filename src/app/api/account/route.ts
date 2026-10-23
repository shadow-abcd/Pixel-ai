import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getApiUser, parseJson } from "@/lib/http";
import { publicUser, revokeAllUserSessions } from "@/lib/auth";

export const dynamic = "force-dynamic";
type UpdateBody = { name?: unknown; settings?: unknown; currentPassword?: unknown; newPassword?: unknown };

export async function PATCH(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<UpdateBody>(request);
  if (!body) return Response.json({ error: "Invalid account update." }, { status: 400 });
  const update: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 80);
    if (!name) return Response.json({ error: "Your name cannot be empty." }, { status: 400 });
    update.name = name;
  }
  if (body.settings && typeof body.settings === "object" && !Array.isArray(body.settings)) {
    update.settings = body.settings as Record<string, unknown>;
  }
  if (typeof body.newPassword === "string") {
    if (body.newPassword.length < 10 || body.newPassword.length > 200) return Response.json({ error: "Choose a password with at least 10 characters." }, { status: 400 });
    const [record] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    const { verifyPassword, hashPassword } = await import("@/lib/auth");
    if (!record || typeof body.currentPassword !== "string" || !verifyPassword(body.currentPassword, record.passwordHash)) return Response.json({ error: "Current password is incorrect." }, { status: 403 });
    update.passwordHash = hashPassword(body.newPassword);
  }
  const [saved] = await db.update(users).set(update).where(and(eq(users.id, user.id))).returning();
  if (!saved) return Response.json({ error: "Account update failed." }, { status: 500 });
  if (update.passwordHash) await revokeAllUserSessions(user.id);
  return Response.json({ user: publicUser(saved) });
}

export async function DELETE(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<{ password?: unknown }>(request);
  const [record] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  const { verifyPassword } = await import("@/lib/auth");
  if (!record || typeof body?.password !== "string" || !verifyPassword(body.password, record.passwordHash)) return Response.json({ error: "Confirm account deletion with your password." }, { status: 403 });
  await db.delete(users).where(eq(users.id, user.id));
  const { clearSessionCookie } = await import("@/lib/auth");
  await clearSessionCookie();
  return Response.json({ ok: true });
}
