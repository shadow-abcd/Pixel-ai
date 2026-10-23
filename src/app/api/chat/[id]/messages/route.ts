import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, chatThreads, usageEvents } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
type MessageBody = { role?: unknown; content?: unknown; attachments?: unknown; sources?: unknown };

export async function GET(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const [thread] = await db.select().from(chatThreads).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).limit(1);
  if (!thread) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const messages = await db.select().from(chatMessages).where(eq(chatMessages.threadId, id)).orderBy(asc(chatMessages.createdAt)).limit(500);
  return Response.json({ thread, messages });
}

export async function POST(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const body = await parseJson<MessageBody>(request);
  const role = body?.role;
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 50_000) return Response.json({ error: "Messages must contain between 1 and 50,000 characters." }, { status: 400 });
  if (role !== "user" && role !== "assistant" && role !== "system") return Response.json({ error: "Invalid message role." }, { status: 400 });
  const [thread] = await db.select().from(chatThreads).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).limit(1);
  if (!thread) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const attachments = Array.isArray(body?.attachments) ? body.attachments.filter((item): item is string => typeof item === "string").slice(0, 8) : [];
  const sources = Array.isArray(body?.sources) ? body.sources.filter((item): item is { title: string; url: string } => Boolean(item && typeof item === "object" && typeof (item as { title?: unknown }).title === "string" && typeof (item as { url?: unknown }).url === "string")).slice(0, 20) : [];
  const [message] = await db.insert(chatMessages).values({ threadId: id, role, content, attachments, sources }).returning();
  const title = thread.title === "New conversation" && role === "user" ? content.slice(0, 64).replace(/\s+/g, " ") : thread.title;
  await db.update(chatThreads).set({ title, updatedAt: new Date() }).where(eq(chatThreads.id, id));
  await db.insert(usageEvents).values({ userId: user.id, kind: "chat_message", units: 1, metadata: { role, mode: thread.mode } });
  return Response.json({ message, title }, { status: 201 });
}
