import { getApiUser } from "@/lib/http";
import { hasEmailDelivery, hasGeminiImage, hasHuggingFace, hasOpenRouter } from "@/lib/env";

export const dynamic = "force-dynamic";
const geminiImageModels = [
  { id: "gemini-nano-banana-2.1", name: "Nano Banana 2.1 · recommended" },
  { id: "gemini-3.1-flash-image", name: "Gemini 3.1 Flash Image" },
  { id: "gemini-3.1-flash-lite-image", name: "Gemini 3.1 Flash Lite Image" },
  { id: "gemini-3-pro-image", name: "Gemini 3 Pro Image" },
  { id: "gemini-2.5-flash-image", name: "Gemini 2.5 Flash Image" },
];

export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const configuredModel = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1";
  return Response.json({
    providers: {
      localModel: "onnx-community/Qwen2.5-0.5B-Instruct",
      localTts: "onnx-community/Kokoro-82M-v1.0-ONNX",
      image: {
        connected: hasGeminiImage,
        name: "Google Gemini native image generation",
        model: geminiImageModels.some((model) => model.id === configuredModel) ? configuredModel : "gemini-nano-banana-2.1",
        models: geminiImageModels,
        note: "Google Imagen was retired from the Gemini API. Nano Banana is Google's current Gemini-native image-generation family.",
        needsKey: !hasGeminiImage,
      },
      video: {
        connected: hasHuggingFace && Boolean(process.env.HF_VIDEO_SPACE),
        name: process.env.HF_VIDEO_SPACE ? `Hugging Face Space · ${process.env.HF_VIDEO_SPACE}` : "No video provider configured",
        setup: hasHuggingFace && process.env.HF_VIDEO_SPACE ? null : "Set HF_TOKEN and HF_VIDEO_SPACE (see SETUP-GUIDE.md) to enable video generation.",
      },
      pollinations: { connected: true, keyless: !process.env.POLLINATIONS_API_KEY },
      openrouter: { connected: hasOpenRouter, model: process.env.OPENROUTER_MODEL || "openrouter/free" },
      openai: { connected: Boolean(process.env.OPENAI_API_KEY), model: process.env.OPENAI_MODEL || "gpt-4o-mini" },
      deepseek: { connected: Boolean(process.env.DEEPSEEK_API_KEY), model: process.env.DEEPSEEK_MODEL || "deepseek-chat" },
      gemini: { connected: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" },
      email: hasEmailDelivery,
    },
  });
}
