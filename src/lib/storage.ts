import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, type AssetKind } from "@/db/schema";

const envNumber = (key: string, fallback: number) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
};

export function workspaceStorageMb() {
  return envNumber("PIXEL_STORAGE_MB", 100_000);
}

export function workspaceStorageBytes() {
  return workspaceStorageMb() * 1024 * 1024;
}

export function workspaceProjectLimit() {
  return envNumber("PIXEL_MAX_PROJECTS", 10_000);
}

// Daily image-generation cap per user. Images go through the free
// Pollinations endpoint, but unbounded generation still wastes bandwidth and
// fills storage, so every account gets a fixed daily allowance.
export function dailyImageLimit() {
  return envNumber("PIXEL_IMAGE_DAILY_LIMIT", 100);
}

// Pure quota decision for the reserve-then-check image flow: exactly `limit`
// images are allowed per day (the route refuses when used > limit), and a
// reservation already counted in `usedToday` is what gets checked.
export function imageQuotaState(usedToday: number, limit = dailyImageLimit()) {
  const used = Number.isFinite(usedToday) && usedToday > 0 ? Math.floor(usedToday) : 0;
  return { limit, used, remaining: Math.max(0, limit - used), exceeded: used > limit };
}

export async function usedStorage(userId: string) {
  const [row] = await db
    .select({ bytes: sql<number>`coalesce(sum(${assets.sizeBytes}), 0)::bigint` })
    .from(assets)
    .where(eq(assets.userId, userId));
  return Number(row?.bytes ?? 0);
}

export async function canStore(userId: string, bytes: number) {
  const used = await usedStorage(userId);
  const quota = workspaceStorageBytes();
  return { allowed: bytes >= 0 && used + bytes <= quota, used, quota };
}

export function isAssetKind(value: unknown): value is AssetKind {
  return ["text", "image", "video", "audio", "chat", "research", "other"].includes(String(value));
}
