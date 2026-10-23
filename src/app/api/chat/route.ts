import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, chatThreads, projects } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Body = { title?: unknown; mode?: unknown; provider?: unknown; folder?: unknown; projectId?: unknown };
const safeModes = ["chat", "thinking", "research", "humanizer"];
const safeProviders = ["local-qwen", "openai", "deepseek", "gemini"];

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 120);
  const mode = params.get("mode");
  const where = and(
    eq(chatThreads.userId, user.id),
    query ? or(ilike(chatThreads.title, `%${query}%`), ilike(chatThreads.folder, `%${query}%`)) : undefined,
    mode && safeModes.includes(mode) ? eq(chatThreads.mode, mode) : undefined,
  );
  const rows = await db.select().from(chatThreads).where(where).orderBy(desc(chatThreads.pinned), desc(chatThreads.updatedAt)).limit(200);
  const threads = await Promise.all(rows.map(async (thread) => {
    const [stats] = await db.select({ count: sql<number>`count(*)::int` }).from(chatMessages).where(eq(chatMessages.threadId, thread.id));
    const [last] = await db.select({ content: chatMessages.content, role: chatMessages.role, createdAt: chatMessages.createdAt }).from(chatMessages).where(eq(chatMessages.threadId, thread.id)).orderBy(desc(chatMessages.createdAt)).limit(1);
    return { ...thread, messageCount: stats?.count ?? 0, lastMessage: last ? { content: last.content.slice(0, 160), role: last.role, createdAt: last.createdAt } : null };
  }));
  return Response.json({ threads });
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<Body>(request);
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 160) : "New conversation";
  const mode = typeof body?.mode === "string" && safeModes.includes(body.mode) ? body.mode : "chat";
  const provider = typeof body?.provider === "string" && safeProviders.includes(body.provider) ? body.provider : "local-qwen";
  const projectId = typeof body?.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId) {
    if (!isUuid(projectId)) return Response.json({ error: "Project not found." }, { status: 404 });
    const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, user.id))).limit(1);
    if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  }
  const [thread] = await db.insert(chatThreads).values({ userId: user.id, title: title || "New conversation", mode, provider, projectId }).returning();
  return Response.json({ thread }, { status: 201 });
}
