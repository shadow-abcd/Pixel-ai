import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, generations, projects, usageEvents } from "@/db/schema";
import { createOwnedAsset } from "@/lib/asset-create";
import { getApiUser, isUuid, parseJson } from "@/lib/http";
import { dailyImageLimit } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const GOOGLE_IMAGE_MODELS = new Set([
  "gemini-nano-banana-2.1",
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-3-pro-image",
  "gemini-2.5-flash-image",
]);
type ImageBody = { provider?: unknown; prompt?: unknown; aspectRatio?: unknown; imageSize?: unknown; projectId?: unknown; style?: unknown; model?: unknown; variations?: unknown };
type GoogleImage = { data?: string; mime_type?: string; mimeType?: string };

function extractImages(payload: Record<string, unknown>): GoogleImage[] {
  const images: GoogleImage[] = [];
  const add = (value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    const candidate = value as GoogleImage;
    const data = typeof candidate.data === "string" ? candidate.data : "";
    const mime = candidate.mime_type || candidate.mimeType;
    if (data && typeof mime === "string" && /^image\/(png|jpeg|webp)$/i.test(mime)) images.push({ data, mime_type: mime.toLowerCase() });
  };
  add(payload.output_image);
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      const record = step && typeof step === "object" ? step as Record<string, unknown> : {};
      if (Array.isArray(record.content)) for (const content of record.content) add(content);
    }
  }
  if (Array.isArray(payload.output)) for (const content of payload.output) add(content);
  if (Array.isArray(payload.candidates)) {
    for (const candidate of payload.candidates) {
      const record = candidate && typeof candidate === "object" ? candidate as Record<string, unknown> : {};
      const content = record.content && typeof record.content === "object" ? record.content as Record<string, unknown> : {};
      if (Array.isArray(content.parts)) {
        for (const part of content.parts) {
          if (!part || typeof part !== "object") continue;
          const candidatePart = part as { inline_data?: GoogleImage; inlineData?: GoogleImage };
          add(candidatePart.inline_data || candidatePart.inlineData);
        }
      }
    }
  }
  return images;
}

function formatProviderError(payload: Record<string, unknown>, status: number) {
  const googleError = payload.error && typeof payload.error === "object" ? payload.error as { message?: string; status?: string } : undefined;
  const message = googleError?.message || (typeof payload.message === "string" ? payload.message : "");
  if (status === 401 || status === 403) return "Google Gemini rejected the API key or the key does not have access to this image model. Check GEMINI_API_KEY and enable the Gemini API for its Google project.";
  if (status === 429) return `Google Gemini rate-limited this generation. Review your project's model quota and billing, then retry. ${message}`.trim();
  if (status === 404) return `Google Gemini could not find the configured image model. Set GEMINI_IMAGE_MODEL to a currently supported model. ${message}`.trim();
  return message || `Google Gemini returned HTTP ${status} for this image request.`;
}

function safeModel(value: unknown) {
  const requested = typeof value === "string" ? value.trim() : "";
  const configured = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1";
  if (requested && GOOGLE_IMAGE_MODELS.has(requested)) return requested;
  return GOOGLE_IMAGE_MODELS.has(configured) ? configured : "gemini-nano-banana-2.1";
}

function safeSize(value: unknown) {
  return value === "2K" ? "2K" : "1K";
}

function safeAspectRatio(value: unknown) {
  const supported = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "21:9"];
  return typeof value === "string" && supported.includes(value) ? value : "1:1";
}


// ---- Pollinations (free Flux images). Works without a key; add POLLINATIONS_API_KEY if their gateway asks for one.
function pollinationsDimensions(aspectRatio: string, imageSize: string) {
  const [w, h] = aspectRatio.split(":").map(Number);
  const long = imageSize === "2K" ? 1536 : 1024;
  if (!w || !h) return { width: long, height: long };
  const scale = long / Math.max(w, h);
  const round = (n: number) => Math.max(256, Math.round((n * scale) / 16) * 16);
  return { width: round(w), height: round(h) };
}

async function pollinationsImage(prompt: string, aspectRatio: string, imageSize: string) {
  const { width, height } = pollinationsDimensions(aspectRatio, imageSize);
  const seed = Math.floor(Math.random() * 1_000_000);
  const key = process.env.POLLINATIONS_API_KEY?.trim();
  const model = process.env.POLLINATIONS_MODEL?.trim() || "flux";
  const query = `model=${encodeURIComponent(model)}&width=${width}&height=${height}&seed=${seed}&nologo=true`;
  const url = key
    ? `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${query}`
    : `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${query}`;
  const res = await fetch(url, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(100_000) });
  if (!res.ok) throw new Error(`Pollinations returned HTTP ${res.status}. ${res.status === 401 || res.status === 403 ? "It may now require a free key: get one at enter.pollinations.ai and set POLLINATIONS_API_KEY." : "Try again in a moment."}`);
  const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) throw new Error("Pollinations did not return an image. Try a shorter prompt or retry.");
  const file = Buffer.from(await res.arrayBuffer());
  if (!file.byteLength) throw new Error("Pollinations returned an empty image.");
  return { file, mime };
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<ImageBody>(request);
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  // Pollinations is used when asked for explicitly, or whenever no Gemini key is set.
  const usePollinations = body?.provider === "pollinations" || !geminiKey;
  const apiKey = geminiKey || "";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 6_000) : "";
  if (!prompt) return Response.json({ error: "Describe the image you want to create." }, { status: 400 });
  const projectId = typeof body?.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId) {
    if (!isUuid(projectId)) return Response.json({ error: "Project not found." }, { status: 404 });
    const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, user.id))).limit(1);
    if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  }
  const variationCount = Math.min(4, Math.max(1, Math.floor(Number(body?.variations) || 1)));
  const aspectRatio = safeAspectRatio(body?.aspectRatio);
  const imageSize = safeSize(body?.imageSize);
  const model = safeModel(body?.model);
  const style = typeof body?.style === "string" ? body.style.trim().slice(0, 100) : "";
  const fullPrompt = style ? `${prompt}\n\nVisual direction: ${style}.` : prompt;

  // Per-user daily image cap (Gemini is billed; Pollinations is fair-use).
  // Reserve the attempt first so concurrent requests cannot all pass the same
  // check; if the reservation pushes today over the limit, undo it. Failed
  // generations still count — they may have consumed provider quota.
  const imageLimit = dailyImageLimit();
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [reservation] = await db
    .insert(usageEvents)
    .values({ userId: user.id, kind: "image_generation", units: variationCount, metadata: { provider: usePollinations ? "pollinations" : "gemini", model } })
    .returning({ id: usageEvents.id });
  const [usedRow] = await db
    .select({ units: sql<number>`coalesce(sum(${usageEvents.units}), 0)::bigint` })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, user.id), eq(usageEvents.kind, "image_generation"), gte(usageEvents.createdAt, dayStart)));
  const imagesUsedToday = Number(usedRow?.units ?? 0);
  if (imagesUsedToday > imageLimit) {
    await db.delete(usageEvents).where(eq(usageEvents.id, reservation.id));
    return Response.json(
      { error: `Today's image limit of ${imageLimit} has been reached (resets midnight UTC). Try again tomorrow, or raise PIXEL_IMAGE_DAILY_LIMIT.`, limit: imageLimit, used: Math.max(0, imagesUsedToday - variationCount) },
      { status: 429 },
    );
  }

  const jobs = await db.insert(generations).values(Array.from({ length: variationCount }, () => ({
    userId: user.id,
    projectId,
    kind: "image" as const,
    provider: usePollinations ? "Pollinations · flux" : `Google Gemini API · ${model}`,
    status: "processing",
    prompt: fullPrompt,
    metadata: { model, aspectRatio, imageSize, stage: "generating" },
  }))).returning();

  const results = await Promise.allSettled(jobs.map(async (job, index) => {
    try {
      if (usePollinations) {
        const { file, mime } = await pollinationsImage(fullPrompt, aspectRatio, imageSize);
        const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
        const pollAsset = await createOwnedAsset({
          userId: user.id,
          projectId,
          name: `${prompt.slice(0, 45).replace(/[^\p{L}\p{N} -]/gu, "").trim() || "Pollinations image"}${variationCount > 1 ? ` (${index + 1})` : ""}.${ext}`,
          kind: "image",
          data: file,
          mimeType: mime,
          prompt: fullPrompt,
          metadata: { provider: "Pollinations", model: "flux", aspectRatio, imageSize, variation: index + 1, variationsRequested: variationCount },
        });
        await db.update(generations).set({ status: "succeeded", assetId: pollAsset.id, metadata: { ...job.metadata, stage: "complete" }, updatedAt: new Date() }).where(eq(generations.id, job.id));
        return pollAsset;
      }
      const googleResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          input: fullPrompt,
          response_format: { type: "image", aspect_ratio: aspectRatio, image_size: imageSize },
        }),
        signal: AbortSignal.timeout(105_000),
      });
      const payload = await googleResponse.json().catch(() => ({})) as Record<string, unknown>;
      if (!googleResponse.ok) throw new Error(formatProviderError(payload, googleResponse.status));
      const image = extractImages(payload)[0];
      if (!image?.data) {
        const outputText = typeof payload.output_text === "string" ? payload.output_text : "";
        const safety = payload.status === "incomplete" ? " Google marked this image interaction incomplete or blocked it by its safety policy." : "";
        throw new Error(`Google Gemini completed the request but returned no image data.${safety}${outputText ? ` Provider note: ${outputText.slice(0, 220)}` : ""}`);
      }
      const file = Buffer.from(image.data.replace(/^data:image\/[^;]+;base64,/i, ""), "base64");
      if (!file.byteLength || file.byteLength > 45 * 1024 * 1024) throw new Error("Google Gemini returned an empty image or an image larger than the 45 MB save limit.");
      const extension = image.mime_type === "image/jpeg" ? "jpg" : image.mime_type === "image/webp" ? "webp" : "png";
      const imageAsset = await createOwnedAsset({
        userId: user.id,
        projectId,
        name: `${prompt.slice(0, 45).replace(/[^\p{L}\p{N} -]/gu, "").trim() || "Gemini image"}${variationCount > 1 ? ` (${index + 1})` : ""}.${extension}`,
        kind: "image",
        data: file,
        mimeType: image.mime_type || "image/png",
        prompt: fullPrompt,
        metadata: { provider: "Google Gemini API", model, aspectRatio, imageSize, interactionId: typeof payload.id === "string" ? payload.id : null, variation: index + 1, variationsRequested: variationCount },
      });
      await db.update(generations).set({ status: "succeeded", assetId: imageAsset.id, metadata: { ...job.metadata, stage: "complete", interactionId: typeof payload.id === "string" ? payload.id : null }, updatedAt: new Date() }).where(eq(generations.id, job.id));
      return imageAsset;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Google Gemini could not generate this image.";
      await db.update(generations).set({ status: "failed", error: message.slice(0, 1000), metadata: { ...job.metadata, stage: "failed" }, updatedAt: new Date() }).where(eq(generations.id, job.id));
      throw error;
    }
  }));
  const generatedAssets = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason instanceof Error ? result.reason.message : "A Google image request failed."] : []);
  if (!generatedAssets.length) return Response.json({ error: errors[0] || "Google Gemini could not create an image. Please retry.", generationId: jobs[0]?.id, failedCount: errors.length }, { status: errors.some((message) => message.toLowerCase().includes("storage limit")) ? 413 : 502 });
  return Response.json({ generationId: jobs[0]?.id, status: "succeeded", asset: generatedAssets[0], assets: generatedAssets, failedCount: errors.length, errors }, { status: 201 });
}

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!isUuid(id)) return Response.json({ error: "Generation not found." }, { status: 404 });
  const [job] = await db.select().from(generations).where(and(eq(generations.id, id), eq(generations.userId, user.id), eq(generations.kind, "image"))).limit(1);
  if (!job) return Response.json({ error: "Generation not found." }, { status: 404 });
  if (job.assetId) {
    const [saved] = await db.select().from(assets).where(and(eq(assets.id, job.assetId), eq(assets.userId, user.id))).limit(1);
    if (saved) { const { data, ...asset } = saved; return Response.json({ status: job.status, asset: { ...asset, hasFile: Boolean(data) }, error: job.error }); }
  }
  return Response.json({ status: job.status, error: job.error });
}
