import { and, asc, desc, eq, gt, or } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatMessages, chatThreads, generations, projects, users } from "@/db/schema";
import { getApiUser } from "@/lib/http";
import { forEachKeysetBatch, streamedJson } from "@/lib/json-stream";

export const dynamic = "force-dynamic";

const ASSET_BATCH = 50;

export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;

  const exportedAt = new Date().toISOString();
  return streamedJson(async (write) => {
    const [account, userProjects] = await Promise.all([
      db.select({ id: users.id, email: users.email, name: users.name, role: users.role, verifiedAt: users.verifiedAt, settings: users.settings, createdAt: users.createdAt }).from(users).where(eq(users.id, user.id)).limit(1),
      db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.createdAt)),
    ]);
    write(`{"exportVersion":1,"exportedAt":${JSON.stringify(exportedAt)},"account":${JSON.stringify(account[0] ?? null)},"projects":${JSON.stringify(userProjects)},"assets":[`);

    // Assets in keyset batches (includes base64 data — never all at once).
    let firstAsset = true;
    let cursorCreatedAt: Date | null = null;
    let cursorId: string | null = null;
    await forEachKeysetBatch(
      async () => {
        const batch: (typeof assets.$inferSelect)[] = await db
          .select()
          .from(assets)
          .where(
            and(
              eq(assets.userId, user.id),
              cursorId
                ? or(gt(assets.createdAt, cursorCreatedAt as Date), and(eq(assets.createdAt, cursorCreatedAt as Date), gt(assets.id, cursorId)))
                : undefined,
            ),
          )
          .orderBy(asc(assets.createdAt), asc(assets.id))
          .limit(ASSET_BATCH);
        return batch;
      },
      (batch) => {
        for (const asset of batch) {
          write(`${firstAsset ? "" : ","}${JSON.stringify(asset)}`);
          firstAsset = false;
        }
        const last = batch[batch.length - 1];
        cursorCreatedAt = last.createdAt;
        cursorId = last.id;
      },
    );

    // Chats: all threads, then all messages in one join (no per-thread query).
    write(`],"chats":[`);
    const threads = await db.select().from(chatThreads).where(eq(chatThreads.userId, user.id)).orderBy(asc(chatThreads.createdAt));
    const messages = await db
      .select({ id: chatMessages.id, threadId: chatMessages.threadId, role: chatMessages.role, content: chatMessages.content, attachments: chatMessages.attachments, sources: chatMessages.sources, createdAt: chatMessages.createdAt })
      .from(chatMessages)
      .innerJoin(chatThreads, eq(chatThreads.id, chatMessages.threadId))
      .where(eq(chatThreads.userId, user.id))
      .orderBy(asc(chatMessages.threadId), asc(chatMessages.createdAt));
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

    // Generations in batches (metadata only, but still unbounded in count).
    write(`],"generations":[`);
    let firstJob = true;
    let jobCursor: { createdAt: Date; id: string } | null = null;
    for (;;) {
      const batch: (typeof generations.$inferSelect)[] = await db
        .select()
        .from(generations)
        .where(
          and(
            eq(generations.userId, user.id),
            jobCursor
              ? or(gt(generations.createdAt, jobCursor.createdAt), and(eq(generations.createdAt, jobCursor.createdAt), gt(generations.id, jobCursor.id)))
              : undefined,
          ),
        )
        .orderBy(asc(generations.createdAt), asc(generations.id))
        .limit(ASSET_BATCH);
      if (!batch.length) break;
      for (const job of batch) {
        write(`${firstJob ? "" : ","}${JSON.stringify(job)}`);
        firstJob = false;
      }
      const last = batch[batch.length - 1];
      jobCursor = { createdAt: last.createdAt, id: last.id };
    }
    write(`]}`);
  }, {
    "Content-Disposition": `attachment; filename="pixel-ai-export-${exportedAt.slice(0, 10)}.json"`,
  });
}
