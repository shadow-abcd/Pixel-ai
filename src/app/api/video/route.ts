import { eq } from "drizzle-orm";
import { db } from "@/db";
import { generations } from "@/db/schema";
import { createOwnedAsset } from "@/lib/asset-create";
import { getApiUser, isUuid, ownsProject, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
// Video from a Hugging Face Space can take minutes. 300s is the Vercel Hobby ceiling with Fluid Compute.
export const maxDuration = 300;

type Body = { prompt?: unknown; mode?: unknown; image?: unknown; projectId?: unknown };

// Hugging Face Spaces differ in their input names. The *_PARAMS env vars are JSON templates:
// "{{prompt}}", "{{image}}" and "{{seed}}" are swapped for real values before the call.
function fill(value: unknown, vars: { prompt: string; image: unknown; seed: number }): unknown {
  if (typeof value === "string") {
    if (value === "{{prompt}}") return vars.prompt;
    if (value === "{{image}}") return vars.image;
    if (value === "{{seed}}") return vars.seed;
    return value.replace("{{prompt}}", vars.prompt);
  }
  if (Array.isArray(value)) return value.map((item) => fill(item, vars));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, fill(v, vars)]));
  return value;
}

// Gradio returns files in different shapes depending on the Space, so search for the first usable URL.
function findVideoUrl(value: unknown): string | null {
  if (typeof value === "string") return /^https?:\/\//.test(value) ? value : null;
  if (Array.isArray(value)) { for (const item of value) { const found = findVideoUrl(item); if (found) return found; } return null; }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.url === "string") return record.url;
    for (const item of Object.values(record)) { const found = findVideoUrl(item); if (found) return found; }
  }
  return null;
}

function dataUrlToBlob(dataUrl: string) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl);
  if (!match) throw new Error("Upload a PNG, JPEG or WebP image for image-to-video.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > 3 * 1024 * 1024) throw new Error("Image is larger than 3 MB. Use a smaller one.");
  return new Blob([bytes], { type: match[1] });
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const token = process.env.HF_TOKEN?.trim();
  const body = await parseJson<Body>(request);
  const mode = body?.mode === "image" ? "image" : "text";
  const space = (mode === "image" ? process.env.HF_I2V_SPACE : process.env.HF_VIDEO_SPACE)?.trim();
  const endpoint = ((mode === "image" ? process.env.HF_I2V_ENDPOINT : process.env.HF_VIDEO_ENDPOINT) || "/generate_video").trim();
  const template = (mode === "image" ? process.env.HF_I2V_PARAMS : process.env.HF_VIDEO_PARAMS) || (mode === "image" ? '{"image":"{{image}}","prompt":"{{prompt}}"}' : '{"prompt":"{{prompt}}"}');

  if (!token || !space) {
    return Response.json({ error: `Video generation is not set up. Add HF_TOKEN and ${mode === "image" ? "HF_I2V_SPACE" : "HF_VIDEO_SPACE"} to your environment (see SETUP-GUIDE.md). No video was generated.` }, { status: 503 });
  }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 2_000) : "";
  if (!prompt && mode === "text") return Response.json({ error: "Describe the video you want." }, { status: 400 });
  const projectId = typeof body?.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId && (!isUuid(projectId) || !(await ownsProject(projectId, user.id)))) return Response.json({ error: "Project not found." }, { status: 404 });

  let params: unknown;
  try { params = JSON.parse(template); } catch { return Response.json({ error: "HF_VIDEO_PARAMS / HF_I2V_PARAMS is not valid JSON." }, { status: 500 }); }

  const [job] = await db.insert(generations).values({ userId: user.id, projectId, kind: "video", provider: `Hugging Face Space · ${space}`, status: "processing", prompt: prompt || "(image to video)", metadata: { space, endpoint, mode } }).returning();
  try {
    const { Client, handle_file } = await import("@gradio/client");
    let image: unknown = null;
    if (mode === "image") {
      if (typeof body?.image !== "string") throw new Error("Choose an image to animate first.");
      image = handle_file(dataUrlToBlob(body.image));
    }
    const client = await Client.connect(space, { token: token as `hf_${string}` });
    const payload = fill(params, { prompt, image, seed: Math.floor(Math.random() * 2_147_483_647) }) as Record<string, unknown>;
    const result = await Promise.race([
      client.predict(endpoint, payload),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The Space took longer than 4.5 minutes. It may be busy or out of free GPU quota. Try again later.")), 270_000)),
    ]);
    const url = findVideoUrl((result as { data?: unknown }).data);
    if (!url) throw new Error("The Space finished but returned no video file. Check HF_VIDEO_ENDPOINT and HF_VIDEO_PARAMS against the Space's 'Use via API' page.");
    const file = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
    if (!file.ok) throw new Error(`Could not download the finished video (HTTP ${file.status}).`);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > 45 * 1024 * 1024) throw new Error("The video was empty or larger than the 45 MB save limit.");
    const mime = (file.headers.get("content-type") || "video/mp4").split(";")[0].trim();
    const type = mime === "video/webm" ? "video/webm" : "video/mp4";
    const asset = await createOwnedAsset({
      userId: user.id,
      projectId,
      name: `${(prompt.slice(0, 45).replace(/[^\p{L}\p{N} -]/gu, "").trim() || "Video")}.${type === "video/webm" ? "webm" : "mp4"}`,
      kind: "video",
      data: bytes,
      mimeType: type,
      prompt,
      metadata: { provider: "Hugging Face Space", space, mode },
    });
    await db.update(generations).set({ status: "succeeded", assetId: asset.id, updatedAt: new Date() }).where(eq(generations.id, job.id));
    return Response.json({ generationId: job.id, status: "succeeded", asset }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video generation failed.";
    await db.update(generations).set({ status: "failed", error: message.slice(0, 1000), updatedAt: new Date() }).where(eq(generations.id, job.id));
    return Response.json({ error: message, generationId: job.id }, { status: message.toLowerCase().includes("quota") ? 429 : 502 });
  }
}

export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  return Response.json({ configured: Boolean(process.env.HF_TOKEN && process.env.HF_VIDEO_SPACE), imageToVideo: Boolean(process.env.HF_TOKEN && process.env.HF_I2V_SPACE) });
}
