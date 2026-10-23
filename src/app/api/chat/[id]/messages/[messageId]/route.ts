import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, chatThreads } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string; messageId: string }> };

export async function PATCH(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id, messageId } = await context.params;
  if (!isUuid(id) || !isUuid(messageId)) return Response.json({ error: "Message not found." }, { status: 404 });
  const body = await parseJson<{ content?: unknown }>(request);
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 50_000) return Response.json({ error: "Messages must contain between 1 and 50,000 characters." }, { status: 400 });
  const [thread] = await db.select({ id: chatThreads.id }).from(chatThreads).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).limit(1);
  if (!thread) return Response.json({ error: "Message not found." }, { status: 404 });
  const [message] = await db.update(chatMessages).set({ content }).where(and(eq(chatMessages.id, messageId), eq(chatMessages.threadId, id), eq(chatMessages.role, "user"))).returning();
  if (!message) return Response.json({ error: "Only your own messages can be edited." }, { status: 404 });
  await db.update(chatThreads).set({ updatedAt: new Date() }).where(eq(chatThreads.id, id));
  return Response.json({ message });
}

export async function DELETE(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id, messageId } = await context.params;
  if (!isUuid(id) || !isUuid(messageId)) return Response.json({ error: "Message not found." }, { status: 404 });
  const [thread] = await db.select({ id: chatThreads.id }).from(chatThreads).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).limit(1);
  if (!thread) return Response.json({ error: "Message not found." }, { status: 404 });
  const [deleted] = await db.delete(chatMessages).where(and(eq(chatMessages.id, messageId), eq(chatMessages.threadId, id))).returning({ id: chatMessages.id });
  if (!deleted) return Response.json({ error: "Message not found." }, { status: 404 });
  await db.update(chatThreads).set({ updatedAt: new Date() }).where(eq(chatThreads.id, id));
  return Response.json({ ok: true });
}
