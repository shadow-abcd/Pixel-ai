import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { getApiUser, isUuid, ownsProject, parseJson } from "@/lib/http";
import { createOwnedAsset } from "@/lib/asset-create";

type Context = { params: Promise<{ id: string }> };
type PatchBody = { name?: unknown; projectId?: unknown; favorite?: unknown; tags?: unknown; folder?: unknown; restore?: unknown; prompt?: unknown };

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Asset not found." }, { status: 404 });
  const [asset] = await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.userId, user.id))).limit(1);
  if (!asset || asset.deletedAt) return Response.json({ error: "Asset not found." }, { status: 404 });
  try {
    const copy = await createOwnedAsset({
      userId: user.id,
      projectId: asset.projectId,
      name: `${asset.name.replace(/\\.[^.]+$/, "")} (copy)${asset.name.includes(".") ? `.${asset.name.split(".").pop()}` : ""}`.slice(0, 160),
      kind: asset.kind,
      content: asset.content,
      data: asset.data ? Buffer.from(asset.data, "base64") : null,
      mimeType: asset.mimeType,
      prompt: asset.prompt,
      folder: asset.folder,
      tags: asset.tags,
      metadata: { ...asset.metadata, duplicatedFrom: asset.id },
    });
    return Response.json({ asset: copy }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not duplicate this asset.";
    return Response.json({ error: message }, { status: message.includes("storage limit") ? 413 : 400 });
  }
}

export async function PATCH(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Asset not found." }, { status: 404 });
  const body = await parseJson<PatchBody>(request);
  if (!body) return Response.json({ error: "Invalid asset changes." }, { status: 400 });
  const update: Partial<typeof assets.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 160);
    if (!name) return Response.json({ error: "Asset name cannot be empty." }, { status: 400 });
    update.name = name;
  }
  if (typeof body.favorite === "boolean") update.favorite = body.favorite;
  if (typeof body.prompt === "string") update.prompt = body.prompt.slice(0, 10_000);
  if (typeof body.projectId === "string" || body.projectId === null) {
    const projectId = typeof body.projectId === "string" && body.projectId ? body.projectId : null;
    if (projectId && (!isUuid(projectId) || !(await ownsProject(projectId, user.id)))) return Response.json({ error: "Project not found." }, { status: 404 });
    update.projectId = projectId;
  }
  if (typeof body.folder === "string") update.folder = body.folder.trim().slice(0, 100);
  if (Array.isArray(body.tags)) update.tags = body.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim().slice(0, 32)).filter(Boolean).slice(0, 20);
  if (body.restore === true) update.deletedAt = null;
  const [asset] = await db.update(assets).set(update).where(and(eq(assets.id, id), eq(assets.userId, user.id))).returning();
  if (!asset) return Response.json({ error: "Asset not found." }, { status: 404 });
  const { data, ...safeAsset } = asset;
  return Response.json({ asset: { ...safeAsset, hasFile: Boolean(data) } });
}

export async function DELETE(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Asset not found." }, { status: 404 });
  const permanent = new URL(request.url).searchParams.get("permanent") === "true";
  if (permanent) {
    const [deleted] = await db.delete(assets).where(and(eq(assets.id, id), eq(assets.userId, user.id))).returning({ id: assets.id });
    if (!deleted) return Response.json({ error: "Asset not found." }, { status: 404 });
    return Response.json({ ok: true, permanentlyDeleted: true });
  }
  const [trashed] = await db.update(assets).set({ deletedAt: new Date(), updatedAt: new Date() }).where(and(eq(assets.id, id), eq(assets.userId, user.id))).returning({ id: assets.id });
  if (!trashed) return Response.json({ error: "Asset not found." }, { status: 404 });
  return Response.json({ ok: true, permanentlyDeleted: false });
}
