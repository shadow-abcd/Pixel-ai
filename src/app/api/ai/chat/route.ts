import { remoteChat, type RemoteChatProvider } from "@/lib/ai-providers";
import { isRemoteChatProvider } from "@/lib/chat-providers";
import { groqVisionModel, isVisionChatProvider, parseImageAttachment } from "@/lib/vision";
import { getApiUser, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Body = { provider?: unknown; messages?: unknown; image?: unknown };

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<Body>(request);
  if (!body || !isRemoteChatProvider(body.provider) || !Array.isArray(body.messages)) return Response.json({ error: "Choose a connected model and provide messages." }, { status: 400 });
  const messages = body.messages
    .filter((item): item is { role: string; content: string } => Boolean(
      item && typeof item === "object" &&
      ["system", "user", "assistant"].includes(String((item as { role?: unknown }).role)) &&
      typeof (item as { content?: unknown }).content === "string",
    ))
    .slice(-24)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 12_000) }));
  if (!messages.some((item) => item.role === "user")) return Response.json({ error: "Add a message to the conversation first." }, { status: 400 });
  const image = body.image === undefined || body.image === null || body.image === "" ? null : parseImageAttachment(body.image);
  if (image && !image.ok) return Response.json({ error: image.error }, { status: 400 });
  if (image && !isVisionChatProvider(body.provider as string)) {
    return Response.json({ error: "Image attachments need Groq or OpenAI — Local Qwen, DeepSeek and OpenRouter chat are text-only." }, { status: 400 });
  }
  try {
    // Groq's default chat model is text-only; image turns use its vision model.
    const content = await remoteChat(body.provider as RemoteChatProvider, messages, AbortSignal.timeout(60_000), {
      image: image?.ok ? { dataUrl: image.dataUrl } : undefined,
      model: image?.ok && body.provider === "groq" ? groqVisionModel() : undefined,
    });
    return Response.json({ content }, { headers: { "Cache-Control": "no-store", "X-AI-Provider": body.provider as string } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The AI provider could not complete this request.";
    return Response.json({ error: message }, { status: message.includes("not connected") ? 503 : 502 });
  }
}
