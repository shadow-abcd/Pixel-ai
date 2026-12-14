// Single source of truth for chat provider ids.
// The UI dropdown (workspace.tsx) offers these same options; keeping the lists
// in one module prevents the drift where a provider accepted by the UI was
// silently coerced or ignored by the API routes.

export const CHAT_PROVIDERS = ["local-qwen", "openai", "deepseek", "gemini", "openrouter"] as const;
export type ChatProvider = (typeof CHAT_PROVIDERS)[number];

// Providers that call a remote API from the server (excludes the in-browser local model).
export const REMOTE_CHAT_PROVIDERS = ["openai", "deepseek", "gemini", "openrouter"] as const;
export type RemoteChatProvider = (typeof REMOTE_CHAT_PROVIDERS)[number];

export function isChatProvider(value: unknown): value is ChatProvider {
  return typeof value === "string" && (CHAT_PROVIDERS as readonly string[]).includes(value);
}

export function isRemoteChatProvider(value: unknown): value is RemoteChatProvider {
  return typeof value === "string" && (REMOTE_CHAT_PROVIDERS as readonly string[]).includes(value);
}
