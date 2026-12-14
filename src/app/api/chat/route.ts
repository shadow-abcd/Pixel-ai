import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, chatThreads, projects } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";
import { isChatProvider } from "@/lib/chat-providers";

export const dynamic = "force-dynamic";
type Body = { title?: unknown; mode?: unknown; provider?: unknown; folder?: unknown; projectId?: unknown };
const safeModes = ["chat", "thinking", "research", "humanizer"];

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
  // Two aggregate queries for the whole page instead of two queries per
  // thread (the old pattern issued up to 400 queries for 200 threads).
  const threadIds = rows.map((thread) => thread.id);
  const [counts, lasts] = threadIds.length
    ? await Promise.all([
      db
        .select({ threadId: chatMessages.threadId, count: sql<number>`count(*)::int` })
        .from(chatMessages)
        .where(inArray(chatMessages.threadId, threadIds))
        .groupBy(chatMessages.threadId),
      db
        .selectDistinctOn([chatMessages.threadId], { threadId: chatMessages.threadId, content: chatMessages.content, role: chatMessages.role, createdAt: chatMessages.createdAt })
        .from(chatMessages)
        .where(inArray(chatMessages.threadId, threadIds))
        .orderBy(chatMessages.threadId, desc(chatMessages.createdAt), desc(chatMessages.id)),
    ])
    : [[], []];
  const countByThread = new Map(counts.map((row) => [row.threadId, row.count]));
  const lastByThread = new Map(lasts.map((row) => [row.threadId, row]));
  const threads = rows.map((thread) => {
    const last = lastByThread.get(thread.id);
    return {
      ...thread,
      messageCount: countByThread.get(thread.id) ?? 0,
      lastMessage: last ? { content: last.content.slice(0, 160), role: last.role, createdAt: last.createdAt } : null,
    };
  });
  return Response.json({ threads });
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<Body>(request);
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 160) : "New conversation";
  const mode = typeof body?.mode === "string" && safeModes.includes(body.mode) ? body.mode : "chat";
  const provider = isChatProvider(body?.provider) ? body.provider : "local-qwen";
  const projectId = typeof body?.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId) {
    if (!isUuid(projectId)) return Response.json({ error: "Project not found." }, { status: 404 });
    const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, user.id))).limit(1);
    if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  }
  const [thread] = await db.insert(chatThreads).values({ userId: user.id, title: title || "New conversation", mode, provider, projectId }).returning();
  return Response.json({ thread }, { status: 201 });
}
