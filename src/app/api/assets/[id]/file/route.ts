import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { getApiUser } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  const [asset] = await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.userId, user.id))).limit(1);
  if (!asset || asset.deletedAt) return Response.json({ error: "File not found." }, { status: 404 });
  let bytes: Buffer;
  if (asset.data) bytes = Buffer.from(asset.data, "base64");
  else if (asset.content !== null) bytes = Buffer.from(asset.content, "utf8");
  else return Response.json({ error: "This asset has no downloadable file." }, { status: 404 });
  const requestedAttachment = new URL(request.url).searchParams.get("download") === "true";
  const safeInlineTypes = ["image/png", "image/jpeg", "image/webp", "image/gif", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/webm", "audio/ogg", "video/mp4", "video/webm", "text/plain; charset=utf-8", "text/markdown; charset=utf-8", "application/json"];
  const inline = safeInlineTypes.includes(asset.mimeType.toLowerCase());
  const attachment = requestedAttachment || !inline;
  const filename = asset.name.replace(/[\\/"\r\n\0]/g, "-").slice(0, 150) || "download";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": safeInlineTypes.includes(asset.mimeType.toLowerCase()) ? asset.mimeType : "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(filename)}`, 
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
