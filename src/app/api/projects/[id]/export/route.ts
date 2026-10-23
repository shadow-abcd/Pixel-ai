import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatMessages, chatThreads, generations, projects } from "@/db/schema";
import { getApiUser, isUuid } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Project not found." }, { status: 404 });
  const [project] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id))).limit(1);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  const [projectAssets, projectThreads, projectGenerations] = await Promise.all([
    db.select().from(assets).where(and(eq(assets.userId, user.id), eq(assets.projectId, id))),
    db.select().from(chatThreads).where(and(eq(chatThreads.userId, user.id), eq(chatThreads.projectId, id))),
    db.select().from(generations).where(and(eq(generations.userId, user.id), eq(generations.projectId, id))),
  ]);
  const chats = await Promise.all(projectThreads.map(async (thread) => ({
    ...thread,
    messages: await db.select().from(chatMessages).where(eq(chatMessages.threadId, thread.id)).orderBy(asc(chatMessages.createdAt)),
  })));
  return new Response(JSON.stringify({
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    project,
    assets: projectAssets,
    chats,
    generations: projectGenerations,
    mediaEncoding: "Assets with binary data include base64-encoded data fields.",
  }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="pixel-ai-project-${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || id.slice(0, 8)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
