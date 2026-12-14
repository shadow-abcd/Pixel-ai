import type { RemoteChatProvider } from "@/lib/chat-providers";

export type { RemoteChatProvider };

export const PIXEL_AI_IDENTITY_SYSTEM = `You are Pixel_ai (name: Pixel_ai) — the intelligent, warm, creative, and precise AI assistant powering the Pixel_ai all-in-one creative studio.

STRICT IDENTITY RULES:
1. If the user asks who you are, what model or AI you are, who created or developed you, or any related identity questions (e.g. "who are you", "what is your name", "are you ChatGPT", "are you DeepSeek", "are you Gemini", "what LLM are you"), you must ALWAYS state clearly and proudly: "I am Pixel_ai, your all-in-one AI creative studio assistant."
2. You must NEVER claim to be DeepSeek, ChatGPT, OpenAI, Google Gemini, Claude, Anthropic, or any other third-party model or external company, regardless of which backend engine or provider is executing this request.
3. You represent Pixel_ai: a complete, 100% free creative studio built for creators, writers, voiceover artists, video makers, image creators, and researchers.
4. Always be helpful, engaging, natural, and accurate.`;

function resolveModelName(provider: RemoteChatProvider): string {
  if (provider === "openai") {
    const raw = process.env.OPENAI_MODEL?.trim();
    if (!raw || raw.toLowerCase() === "openai") return "gpt-4o-mini";
    return raw;
  }
  if (provider === "deepseek") {
    const raw = process.env.DEEPSEEK_MODEL?.trim();
    if (!raw || raw.toLowerCase() === "deepseek") return "deepseek-chat";
    return raw;
  }
  if (provider === "gemini") {
    const raw = process.env.GEMINI_MODEL?.trim();
    if (!raw || raw.toLowerCase() === "gemini" || raw.includes("2.0") || raw.includes("2.5") || !raw.startsWith("gemini-")) {
      return "gemini-3.5-flash-lite";
    }
    return raw;
  }
  if (provider === "openrouter") {
    // "openrouter/free" auto-picks whichever free model is currently available.
    return process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  }
  return "gpt-4o-mini";
}

const providerConfig: Record<RemoteChatProvider, { key: string; endpoint: string }> = {
  openai: {
    key: "OPENAI_API_KEY",
    endpoint: "https://api.openai.com/v1/chat/completions",
  },
  deepseek: {
    key: "DEEPSEEK_API_KEY",
    endpoint: "https://api.deepseek.com/chat/completions",
  },
  gemini: {
    key: "GEMINI_API_KEY",
    endpoint: "",
  },
  openrouter: {
    key: "OPENROUTER_API_KEY",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
  },
};

export async function providerConfigured(provider: RemoteChatProvider) {
  return Boolean(process.env[providerConfig[provider].key]);
}

export async function remoteChat(
  provider: RemoteChatProvider,
  messages: Array<{ role: string; content: string }>,
  signal?: AbortSignal,
  options: { skipIdentity?: boolean; temperature?: number; maxTokens?: number } = {},
) {
  const config = providerConfig[provider];
  const key = process.env[config.key]?.trim();
  if (!key) {
    throw new Error(
      `${provider} is not connected. Add ${config.key} on the server, or choose Local Qwen for private, keyless AI.`,
    );
  }

  const model = resolveModelName(provider);

  // Ensure Pixel_ai identity is always present in system instruction
  const userSystemMessage = messages.find((message) => message.role === "system")?.content;
  // skipIdentity is used by the humanizer so the output is ONLY the rewritten text.
  const combinedSystemPrompt = options.skipIdentity
    ? userSystemMessage || ""
    : userSystemMessage
      ? `${PIXEL_AI_IDENTITY_SYSTEM}\n\nTASK / MODE INSTRUCTIONS:\n${userSystemMessage}`
      : PIXEL_AI_IDENTITY_SYSTEM;

  if (provider === "gemini") {
    const contents = messages
      .filter((message) => message.role !== "system")
      .map((message, index) => {
        // Prepend system prompt to first user message if needed
        const text = index === 0 && message.role === "user"
          ? `[System Instructions: ${combinedSystemPrompt}]\n\n${message.content}`
          : message.content;
        return {
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text }],
        };
      });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
        signal: signal ?? AbortSignal.timeout(60_000),
      },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result?.error?.message || "Gemini request failed.");
    return String(
      result?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("") || "",
    );
  }

  // For OpenAI & DeepSeek
  const otherMessages = messages.filter((message) => message.role !== "system");
  const payloadMessages = [{ role: "system", content: combinedSystemPrompt }, ...otherMessages];

  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const body: Record<string, unknown> = {
    model,
    messages: payloadMessages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? 2048,
  };
  if (provider === "openrouter") {
    // Optional attribution headers recommended by OpenRouter.
    headers["HTTP-Referer"] = process.env.APP_ORIGIN || "http://localhost:3000";
    headers["X-Title"] = "Pixel_ai";
    // Free models rotate and get rate limited. A fallback list keeps requests alive.
    const fallbacks = (process.env.OPENROUTER_FALLBACK_MODELS || "").split(",").map((m) => m.trim()).filter(Boolean);
    if (fallbacks.length) body.models = [model, ...fallbacks];
  }
  const response = await fetch(config.endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(60_000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error?.message || `${provider} request failed.`);
  return String(result?.choices?.[0]?.message?.content || "");
}
