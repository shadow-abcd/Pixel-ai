import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatThreads, generations, projects, usageEvents } from "@/db/schema";
import { getApiUser } from "@/lib/http";
import { dailyImageLimit, workspaceProjectLimit, workspaceStorageBytes } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [storage, projectCount, chatCount, generationCount, recentActivity, imagesToday] = await Promise.all([
    db.select({ bytes: sql<number>`coalesce(sum(${assets.sizeBytes}), 0)::bigint` }).from(assets).where(eq(assets.userId, user.id)),
    db.select({ count: sql<number>`count(*)::int` }).from(projects).where(eq(projects.userId, user.id)),
    db.select({ count: sql<number>`count(*)::int` }).from(chatThreads).where(eq(chatThreads.userId, user.id)),
    db.select({ count: sql<number>`count(*)::int` }).from(generations).where(and(eq(generations.userId, user.id), gte(generations.createdAt, monthStart))),
    db.select({ id: usageEvents.id, kind: usageEvents.kind, units: usageEvents.units, createdAt: usageEvents.createdAt, metadata: usageEvents.metadata }).from(usageEvents).where(and(eq(usageEvents.userId, user.id), sql`${usageEvents.kind} <> 'api_request'`, sql`${usageEvents.kind} <> 'image_generation'`)).orderBy(desc(usageEvents.createdAt)).limit(8),
    db.select({ units: sql<number>`coalesce(sum(${usageEvents.units}), 0)::bigint` }).from(usageEvents).where(and(eq(usageEvents.userId, user.id), eq(usageEvents.kind, "image_generation"), gte(usageEvents.createdAt, dayStart))),
  ]);
  const quotaBytes = workspaceStorageBytes();
  const usedBytes = Number(storage[0]?.bytes ?? 0);
  return Response.json({
    usage: {
      storageBytes: usedBytes,
      storageQuotaBytes: quotaBytes,
      storagePercent: Math.min(100, Math.round((usedBytes / quotaBytes) * 100)),
      projects: projectCount[0]?.count ?? 0,
      projectLimit: workspaceProjectLimit(),
      conversations: chatCount[0]?.count ?? 0,
      generationsThisMonth: generationCount[0]?.count ?? 0,
      imagesToday: Number(imagesToday[0]?.units ?? 0),
      imageDailyLimit: dailyImageLimit(),
    },
    activity: recentActivity,
  });
}
