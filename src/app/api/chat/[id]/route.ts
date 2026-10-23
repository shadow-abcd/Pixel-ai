import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatThreads, projects } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
type Body = { title?: unknown; folder?: unknown; provider?: unknown; mode?: unknown; pinned?: unknown; favorite?: unknown; projectId?: unknown };
const modes = ["chat", "thinking", "research", "humanizer"];
const providers = ["local-qwen", "openai", "deepseek", "gemini"];

export async function PATCH(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const body = await parseJson<Body>(request);
  if (!body) return Response.json({ error: "Invalid conversation changes." }, { status: 400 });
  const update: Partial<typeof chatThreads.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.title === "string") {
    const title = body.title.trim().slice(0, 160);
    if (!title) return Response.json({ error: "Conversation name cannot be empty." }, { status: 400 });
    update.title = title;
  }
  if (typeof body.folder === "string") update.folder = body.folder.trim().slice(0, 100);
  if (typeof body.pinned === "boolean") update.pinned = body.pinned;
  if (typeof body.favorite === "boolean") update.favorite = body.favorite;
  if (typeof body.mode === "string" && modes.includes(body.mode)) update.mode = body.mode;
  if (typeof body.provider === "string" && providers.includes(body.provider)) update.provider = body.provider;
  if (typeof body.projectId === "string" || body.projectId === null) {
    const projectId = typeof body.projectId === "string" && body.projectId ? body.projectId : null;
    if (projectId) {
      if (!isUuid(projectId)) return Response.json({ error: "Project not found." }, { status: 404 });
      const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, user.id))).limit(1);
      if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
    }
    update.projectId = projectId;
  }
  const [thread] = await db.update(chatThreads).set(update).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).returning();
  if (!thread) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return Response.json({ thread });
}

export async function DELETE(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Conversation not found." }, { status: 404 });
  const [deleted] = await db.delete(chatThreads).where(and(eq(chatThreads.id, id), eq(chatThreads.userId, user.id))).returning({ id: chatThreads.id });
  if (!deleted) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return Response.json({ ok: true });
}
