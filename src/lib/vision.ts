// Image attachments for chat. Groq's default chat model (openai/gpt-oss-120b)
// is text-only, so image turns are served by a vision-capable model instead.

// Providers whose wire format we know carries image_url content parts and
// whose default model accepts images. DeepSeek/OpenRouter/local models are
// text-only or model-dependent, so attachments are rejected up front for them.
export const VISION_CHAT_PROVIDERS = ["groq", "openai"] as const;
export type VisionChatProvider = (typeof VISION_CHAT_PROVIDERS)[number];

export function isVisionChatProvider(provider: string): provider is VisionChatProvider {
  return (VISION_CHAT_PROVIDERS as readonly string[]).includes(provider);
}

// Groq's current documented vision model (console.groq.com/docs/vision).
// The gpt-oss default is text-only; Llama 4 vision IDs were decommissioned
// in 2026. Override with GROQ_VISION_MODEL if Groq rotates the catalog.
export const DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b";

export function groqVisionModel() {
  return process.env.GROQ_VISION_MODEL?.trim() || DEFAULT_GROQ_VISION_MODEL;
}

// Vercel caps function request payloads around 4.5MB; a base64 data URL
// inflates by 4/3, so a 2MB decoded cap keeps requests comfortably under it
// (Groq itself accepts far larger images).
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ParsedImageAttachment =
  | { ok: true; dataUrl: string; mime: string; bytes: number }
  | { ok: false; error: string };

// Validates an image sent as a `data:<mime>;base64,<payload>` URL. Pure and
// dependency-free so it can be unit tested without a browser or provider.
export function parseImageAttachment(value: unknown): ParsedImageAttachment {
  if (typeof value !== "string" || !value) {
    return { ok: false, error: "Attach an image as a data URL." };
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) {
    return { ok: false, error: "Images must be JPEG, PNG or WebP data URLs." };
  }
  const mime = match[1];
  const payload = match[2];
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const bytes = Math.floor((payload.length * 3) / 4) - padding;
  if (bytes <= 0) {
    return { ok: false, error: "The attached image is empty." };
  }
  if (bytes > MAX_IMAGE_BYTES) {
    return { ok: false, error: `Images must be ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB or smaller.` };
  }
  return { ok: true, dataUrl: value, mime, bytes };
}
