import { getApiUser } from "@/lib/http";
import { hasEmailDelivery, hasGroq, hasHuggingFace, hasOpenRouter } from "@/lib/env";

export const dynamic = "force-dynamic";
export async function GET() {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  return Response.json({
    providers: {
      localModel: "onnx-community/Qwen2.5-0.5B-Instruct",
      localTts: "onnx-community/Kokoro-82M-v1.0-ONNX",
      image: {
        connected: true,
        name: "Pollinations Flux image generation (free, no key)",
        model: "flux",
        models: [{ id: "flux", name: "Flux · free, no key needed" }],
        note: "Images are rendered by the free Pollinations Flux endpoint. No API key or account is required; the service applies its own fair-use limits.",
        needsKey: false,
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
      groq: { connected: hasGroq, model: process.env.GROQ_MODEL || "openai/gpt-oss-120b" },
      email: hasEmailDelivery,
    },
  });
}
