import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, type AssetKind, type JsonObject } from "@/db/schema";
import { workspaceStorageBytes } from "@/lib/storage";
import { ownsProject } from "@/lib/http";

export type CreateOwnedAssetInput = {
  userId: string;
  name: string;
  kind: AssetKind;
  projectId?: string | null;
  content?: string | null;
  data?: Buffer | null;
  mimeType?: string;
  prompt?: string | null;
  metadata?: JsonObject;
  tags?: string[];
  folder?: string;
  favorite?: boolean;
};

export async function createOwnedAsset(input: CreateOwnedAssetInput) {
  if (input.projectId && !(await ownsProject(input.projectId, input.userId))) throw new Error("The selected project no longer exists.");
  const content = input.content ?? null;
  const data = input.data?.toString("base64") ?? null;
  const sizeBytes = input.data?.byteLength ?? (content ? Buffer.byteLength(content, "utf8") : 0);
  const quota = workspaceStorageBytes();
  const asset = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.userId})::bigint)`);
    const [usage] = await tx.select({ bytes: sql<number>`coalesce(sum(${assets.sizeBytes}), 0)::double precision` }).from(assets).where(eq(assets.userId, input.userId));
    if (Number(usage?.bytes ?? 0) + sizeBytes > quota) throw new Error(`This file exceeds the ${Math.round(quota / (1024 * 1024))} MB workspace storage limit. Empty trash or delete old files to make room.`);
    const [created] = await tx.insert(assets).values({
      userId: input.userId,
      projectId: input.projectId ?? null,
      name: input.name.slice(0, 160),
      kind: input.kind,
      content,
      data,
      mimeType: input.mimeType ?? "application/octet-stream",
      sizeBytes,
      prompt: input.prompt ?? null,
      tags: input.tags ?? [],
      folder: input.folder ?? "",
      favorite: input.favorite ?? false,
      metadata: input.metadata ?? {},
    }).returning();
    return created;
  });
  const { data: _privateData, ...publicAsset } = asset;
  return { ...publicAsset, hasFile: Boolean(data) };
}
