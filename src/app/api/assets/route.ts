import { and, desc, eq, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { getApiUser, isUuid, ownsProject, parseJson } from "@/lib/http";
import { isAssetKind } from "@/lib/storage";
import { createOwnedAsset } from "@/lib/asset-create";

export const dynamic = "force-dynamic";
type AssetBody = {
  name?: unknown;
  kind?: unknown;
  content?: unknown;
  data?: unknown;
  mimeType?: unknown;
  projectId?: unknown;
  prompt?: unknown;
  tags?: unknown;
  folder?: unknown;
  metadata?: unknown;
};

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 100);
  const kind = params.get("kind");
  const projectId = params.get("projectId");
  const includeTrash = params.get("trash") === "true";
  const favorite = params.get("favorite") === "true";
  if (projectId && !isUuid(projectId)) return Response.json({ error: "Project not found." }, { status: 404 });
  const conditions = [eq(assets.userId, user.id)];
  if (includeTrash) conditions.push(isNotNull(assets.deletedAt));
  else conditions.push(isNull(assets.deletedAt));
  if (kind && kind !== "all") {
    if (!isAssetKind(kind)) return Response.json({ error: "Unknown asset type." }, { status: 400 });
    conditions.push(eq(assets.kind, kind));
  }
  if (projectId) conditions.push(eq(assets.projectId, projectId));
  if (favorite) conditions.push(eq(assets.favorite, true));
  if (query) conditions.push(or(ilike(assets.name, `%${query}%`), ilike(assets.prompt, `%${query}%`), ilike(assets.content, `%${query}%`))!);
  const rows = await db.select().from(assets).where(and(...conditions)).orderBy(desc(assets.updatedAt)).limit(200);
  return Response.json({ assets: rows.map(({ data, ...asset }) => ({ ...asset, hasFile: Boolean(data) })) });
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<AssetBody>(request);
  if (!body || !isAssetKind(body.kind)) return Response.json({ error: "Choose a valid asset type." }, { status: 400 });
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : "";
  if (!name) return Response.json({ error: "Add a name for this asset." }, { status: 400 });
  const projectId = typeof body.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId && (!isUuid(projectId) || !(await ownsProject(projectId, user.id)))) return Response.json({ error: "Project not found." }, { status: 404 });
  const content = typeof body.content === "string" ? body.content : null;
  const requestedMime = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "";
  const mimeAllowlist: Record<string, string[]> = {
    text: ["text/plain", "text/markdown", "application/json"], research: ["text/plain", "text/markdown", "application/json"], chat: ["text/plain", "text/markdown", "application/json"],
    image: ["image/png", "image/jpeg", "image/webp", "image/gif"], audio: ["audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/webm", "audio/ogg"],
    video: ["video/mp4", "video/webm"], other: ["application/octet-stream"],
  };
  if (content !== null && typeof body.data === "string" && body.data) return Response.json({ error: "Save text or file bytes separately." }, { status: 400 });
  const defaultMime = body.kind === "text" || body.kind === "research" || body.kind === "chat" ? "text/plain" : "application/octet-stream";
  const safeMime = requestedMime || defaultMime;
  if (!mimeAllowlist[body.kind].includes(safeMime)) return Response.json({ error: "That file format is not allowed for this asset type." }, { status: 415 });
  const mimeType = safeMime.startsWith("text/") ? `${safeMime}; charset=utf-8` : safeMime;
  let data: string | null = null;
  let sizeBytes = content ? Buffer.byteLength(content, "utf8") : 0;
  if (typeof body.data === "string" && body.data) {
    const encoded = body.data.replace(/^data:[^;,]+;base64,/, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length > 70_000_000) return Response.json({ error: "That file is not a valid supported upload." }, { status: 400 });
    const decoded = Buffer.from(encoded, "base64");
    sizeBytes = decoded.byteLength;
    if (!sizeBytes) return Response.json({ error: "This file is empty." }, { status: 400 });
    data = decoded.toString("base64");
  }
  if (!content && !data) return Response.json({ error: "Add some text or a file before saving." }, { status: 400 });
  const tags = Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim().slice(0, 32)).filter(Boolean).slice(0, 20) : [];
  const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata as Record<string, unknown> : {};
  try {
    const asset = await createOwnedAsset({
      userId: user.id,
      projectId,
      name,
      kind: body.kind,
      content,
      data: data ? Buffer.from(data, "base64") : null,
      mimeType,
      prompt: typeof body.prompt === "string" ? body.prompt.slice(0, 10_000) : null,
      tags,
      folder: typeof body.folder === "string" ? body.folder.trim().slice(0, 100) : "",
      metadata,
    });
    return Response.json({ asset }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save this asset.";
    return Response.json({ error: message }, { status: message.includes("storage limit") ? 413 : 400 });
  }
}
