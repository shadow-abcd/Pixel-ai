import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatMessages, chatThreads, generations, projects, users } from "@/db/schema";
import { getApiUser } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const [account, userProjects, userAssets, threads, jobs] = await Promise.all([
    db.select({ id: users.id, email: users.email, name: users.name, role: users.role, verifiedAt: users.verifiedAt, settings: users.settings, createdAt: users.createdAt }).from(users).where(eq(users.id, user.id)).limit(1),
    db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.createdAt)),
    db.select().from(assets).where(eq(assets.userId, user.id)).orderBy(desc(assets.createdAt)),
    db.select().from(chatThreads).where(eq(chatThreads.userId, user.id)).orderBy(desc(chatThreads.createdAt)),
    db.select().from(generations).where(eq(generations.userId, user.id)).orderBy(desc(generations.createdAt)),
  ]);
  const transcripts = await Promise.all(threads.map(async (thread) => ({
    ...thread,
    messages: await db.select().from(chatMessages).where(and(eq(chatMessages.threadId, thread.id))).orderBy(chatMessages.createdAt),
  })));
  const exportData = {
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    account: account[0],
    projects: userProjects,
    assets: userAssets.map(({ data, ...asset }) => ({ ...asset, data })),
    chats: transcripts,
    generations: jobs,
  };
  return new Response(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="pixel-ai-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
