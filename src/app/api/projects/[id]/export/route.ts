import { and, asc, eq, gt, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatMessages, chatThreads, generations, projects } from "@/db/schema";
import { getApiUser, isUuid } from "@/lib/http";
import { forEachKeysetBatch, streamedJson } from "@/lib/json-stream";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const ASSET_BATCH = 50;

export async function GET(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Project not found." }, { status: 404 });
  const [project] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id))).limit(1);
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });

  const exportedAt = new Date().toISOString();
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || id.slice(0, 8);
  return streamedJson(async (write) => {
    write(`{"exportVersion":1,"exportedAt":${JSON.stringify(exportedAt)},"project":${JSON.stringify(project)},"assets":[`);

    // Project assets in keyset batches (base64 media never all in memory).
    let firstAsset = true;
    let cursorCreatedAt: Date | null = null;
    let cursorId: string | null = null;
    for (;;) {
      const batch: (typeof assets.$inferSelect)[] = await db
        .select()
        .from(assets)
        .where(
          and(
            eq(assets.userId, user.id),
            eq(assets.projectId, id),
            cursorId
              ? or(gt(assets.createdAt, cursorCreatedAt as Date), and(eq(assets.createdAt, cursorCreatedAt as Date), gt(assets.id, cursorId)))
              : undefined,
          ),
        )
        .orderBy(asc(assets.createdAt), asc(assets.id))
        .limit(ASSET_BATCH);
      if (!batch.length) break;
      for (const asset of batch) {
        write(`${firstAsset ? "" : ","}${JSON.stringify(asset)}`);
        firstAsset = false;
      }
      const last = batch[batch.length - 1];
      cursorCreatedAt = last.createdAt;
      cursorId = last.id;
    }

    // Project chats: threads then one joined query for their messages.
    write(`],"chats":[`);
    const threads = await db.select().from(chatThreads).where(and(eq(chatThreads.userId, user.id), eq(chatThreads.projectId, id))).orderBy(asc(chatThreads.createdAt));
    const threadIds = threads.map((thread) => thread.id);
    const messages = threadIds.length
      ? await db
        .select({ id: chatMessages.id, threadId: chatMessages.threadId, role: chatMessages.role, content: chatMessages.content, attachments: chatMessages.attachments, sources: chatMessages.sources, createdAt: chatMessages.createdAt })
        .from(chatMessages)
        // threadIds are already scoped to this user and project above
        .where(inArray(chatMessages.threadId, threadIds))
        .orderBy(asc(chatMessages.threadId), asc(chatMessages.createdAt))
      : [];
    const messagesByThread = new Map<string, typeof messages>();
    for (const message of messages) {
      const list = messagesByThread.get(message.threadId);
      if (list) list.push(message);
      else messagesByThread.set(message.threadId, [message]);
    }
    let firstThread = true;
    for (const thread of threads) {
      write(`${firstThread ? "" : ","}${JSON.stringify({ ...thread, messages: messagesByThread.get(thread.id) ?? [] })}`);
      firstThread = false;
    }

    write(`],"generations":[`);
    let firstJob = true;
    let jobCursor: { createdAt: Date; id: string } | null = null;
    await forEachKeysetBatch(
      async () => {
        const batch: (typeof generations.$inferSelect)[] = await db
          .select()
          .from(generations)
          .where(
            and(
              eq(generations.userId, user.id),
              eq(generations.projectId, id),
              jobCursor
                ? or(gt(generations.createdAt, jobCursor.createdAt), and(eq(generations.createdAt, jobCursor.createdAt), gt(generations.id, jobCursor.id)))
                : undefined,
            ),
          )
          .orderBy(asc(generations.createdAt), asc(generations.id))
          .limit(ASSET_BATCH);
        return batch;
      },
      (batch) => {
        for (const job of batch) {
          write(`${firstJob ? "" : ","}${JSON.stringify(job)}`);
          firstJob = false;
        }
        const last = batch[batch.length - 1];
        jobCursor = { createdAt: last.createdAt, id: last.id };
      },
    );
    write(`],"mediaEncoding":"Assets with binary data include base64-encoded data fields."}`);
  }, {
    "Content-Disposition": `attachment; filename="pixel-ai-project-${safeName}.json"`,
  });
}
