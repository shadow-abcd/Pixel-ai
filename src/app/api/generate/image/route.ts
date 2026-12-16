import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, generations, projects, usageEvents } from "@/db/schema";
import { createOwnedAsset } from "@/lib/asset-create";
import { getApiUser, isUuid, parseJson } from "@/lib/http";
import { dailyImageLimit, imageQuotaState } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
type ImageBody = { prompt?: unknown; aspectRatio?: unknown; imageSize?: unknown; projectId?: unknown; style?: unknown; variations?: unknown };

function safeSize(value: unknown) {
  return value === "2K" ? "2K" : "1K";
}

function safeAspectRatio(value: unknown) {
  const supported = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "21:9"];
  return typeof value === "string" && supported.includes(value) ? value : "1:1";
}

// Pollinations (free Flux images). Works without a key; add POLLINATIONS_API_KEY if their gateway asks for one.
function pollinationsDimensions(aspectRatio: string, imageSize: string) {
  const [w, h] = aspectRatio.split(":").map(Number);
  const long = imageSize === "2K" ? 1536 : 1024;
  if (!w || !h) return { width: long, height: long };
  const scale = long / Math.max(w, h);
  const round = (n: number) => Math.max(256, Math.round((n * scale) / 16) * 16);
  return { width: round(w), height: round(h) };
}

// The free Pollinations gateway occasionally 5xx/429s, hangs or answers with
// an HTML page instead of an image. One automatic retry with a short backoff
// absorbs those transients; hard 4xx answers (bad prompt, key problems) are
// never retried. Per-attempt timeout is 55s so two attempts plus backoff stay
// inside this route's maxDuration of 120s.
const POLLINATIONS_ATTEMPTS = 2;
const POLLINATIONS_BACKOFF_MS = 1_500;
const POLLINATIONS_TIMEOUT_MS = 55_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function pollinationsImage(prompt: string, aspectRatio: string, imageSize: string) {
  const { width, height } = pollinationsDimensions(aspectRatio, imageSize);
  const key = process.env.POLLINATIONS_API_KEY?.trim();
  const model = process.env.POLLINATIONS_MODEL?.trim() || "flux";
  let lastError = new Error("Image generation failed.");

  for (let attempt = 1; attempt <= POLLINATIONS_ATTEMPTS; attempt += 1) {
    if (attempt > 1) await sleep(POLLINATIONS_BACKOFF_MS);
    // Fresh seed per attempt so a retry does not replay the same canvas.
    const seed = Math.floor(Math.random() * 1_000_000);
    const query = `model=${encodeURIComponent(model)}&width=${width}&height=${height}&seed=${seed}&nologo=true`;
    const url = key
      ? `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${query}`
      : `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${query}`;

    let res: Response;
    try {
      res = await fetch(url, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(POLLINATIONS_TIMEOUT_MS) });
    } catch {
      lastError = new Error("Pollinations could not be reached (network timeout). Try again in a moment.");
      continue; // transient — worth one retry
    }

    if (!res.ok) {
      const message = `Pollinations returned HTTP ${res.status}. ${res.status === 401 || res.status === 403 ? "It may now require a free key: get one at enter.pollinations.ai and set POLLINATIONS_API_KEY." : "Try again in a moment."}`;
      lastError = new Error(message);
      if (res.status !== 429 && res.status < 500) throw lastError; // hard 4xx — do not retry
      continue; // 429 / 5xx — transient
    }

    const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
    if (!/^image\/(png|jpeg|webp)$/.test(mime)) {
      lastError = new Error("Pollinations did not return an image. Try a shorter prompt or retry.");
      continue; // often an HTML rate-limit page — retry once
    }
    const file = Buffer.from(await res.arrayBuffer());
    if (!file.byteLength) {
      lastError = new Error("Pollinations returned an empty image.");
      continue;
    }
    return { file, mime };
  }
  throw lastError;
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<ImageBody>(request);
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
  const style = typeof body?.style === "string" ? body.style.trim().slice(0, 100) : "";
  const fullPrompt = style ? `${prompt}\n\nVisual direction: ${style}.` : prompt;

  // Per-user daily image cap. Reserve the attempt first so concurrent
  // requests cannot all pass the same check; if the reservation pushes today
  // over the limit, undo it. Failed generations still count — they may have
  // consumed provider quota.
  const imageLimit = dailyImageLimit();
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [reservation] = await db
    .insert(usageEvents)
    .values({ userId: user.id, kind: "image_generation", units: variationCount, metadata: { provider: "pollinations" } })
    .returning({ id: usageEvents.id });
  const [usedRow] = await db
    .select({ units: sql<number>`coalesce(sum(${usageEvents.units}), 0)::bigint` })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, user.id), eq(usageEvents.kind, "image_generation"), gte(usageEvents.createdAt, dayStart)));
  const imagesUsedToday = Number(usedRow?.units ?? 0);
  const quota = imageQuotaState(imagesUsedToday);
  if (quota.exceeded) {
    await db.delete(usageEvents).where(eq(usageEvents.id, reservation.id));
    return Response.json(
      { error: `Today's image limit of ${quota.limit} has been reached (resets midnight UTC). Try again tomorrow, or raise PIXEL_IMAGE_DAILY_LIMIT.`, limit: quota.limit, used: Math.max(0, quota.used - variationCount) },
      { status: 429 },
    );
  }

  const jobs = await db.insert(generations).values(Array.from({ length: variationCount }, () => ({
    userId: user.id,
    projectId,
    kind: "image" as const,
    provider: "Pollinations · flux",
    status: "processing",
    prompt: fullPrompt,
    metadata: { model: "flux", aspectRatio, imageSize, stage: "generating" },
  }))).returning();

  const results = await Promise.allSettled(jobs.map(async (job, index) => {
    try {
      const { file, mime } = await pollinationsImage(fullPrompt, aspectRatio, imageSize);
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const asset = await createOwnedAsset({
        userId: user.id,
        projectId,
        name: `${prompt.slice(0, 45).replace(/[^\p{L}\p{N} -]/gu, "").trim() || "Pollinations image"}${variationCount > 1 ? ` (${index + 1})` : ""}.${ext}`,
        kind: "image",
        data: file,
        mimeType: mime,
        prompt: fullPrompt,
        metadata: { provider: "Pollinations", model: "flux", aspectRatio, imageSize, variation: index + 1, variationsRequested: variationCount },
      });
      await db.update(generations).set({ status: "succeeded", assetId: asset.id, metadata: { ...job.metadata, stage: "complete" }, updatedAt: new Date() }).where(eq(generations.id, job.id));
      return asset;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Image generation failed.";
      await db.update(generations).set({ status: "failed", error: message.slice(0, 1000), metadata: { ...job.metadata, stage: "failed" }, updatedAt: new Date() }).where(eq(generations.id, job.id));
      throw error;
    }
  }));
  const generatedAssets = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason instanceof Error ? result.reason.message : "An image request failed."] : []);
  if (!generatedAssets.length) return Response.json({ error: errors[0] || "Image generation failed. Please retry.", generationId: jobs[0]?.id, failedCount: errors.length }, { status: errors.some((message) => message.toLowerCase().includes("storage limit")) ? 413 : 502 });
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
