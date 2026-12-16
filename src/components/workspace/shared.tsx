export type User = { id: string; email: string; name: string; role: string; verified: boolean; settings: Record<string, unknown>; createdAt: string | Date };
export type Asset = { id: string; userId: string; projectId: string | null; name: string; kind: string; content: string | null; mimeType: string; sizeBytes: number; prompt: string | null; folder: string; tags: string[]; metadata: Record<string, unknown>; favorite: boolean; deletedAt: string | Date | null; createdAt: string | Date; updatedAt: string | Date; hasFile?: boolean };
export type Project = { id: string; name: string; description: string; color: string; favorite: boolean; createdAt: string | Date; updatedAt: string | Date; assetCount: number; chatCount: number };
export type ChatMessage = { id: string; threadId: string; role: string; content: string; sources?: Array<{ title: string; url: string }>; attachments?: string[]; createdAt: string | Date };
export type Thread = { id: string; title: string; folder: string; provider: string; mode: string; pinned: boolean; favorite: boolean; projectId: string | null; messageCount: number; lastMessage: { content: string; role: string; createdAt: string | Date } | null; updatedAt: string | Date };
export type Usage = { usage: { storageBytes: number; storageQuotaBytes: number; storagePercent: number; projects: number; projectLimit: number; conversations: number; generationsThisMonth: number }; activity: Array<{ id: string; kind: string; units: number; createdAt: string | Date; metadata: Record<string, unknown> }> };
export type ProviderStatus = { providers?: { localModel?: string; localTts?: string; image?: { connected: boolean; name: string; model: string; models: Array<{ id: string; name: string }>; note: string; needsKey: boolean }; video?: { connected: boolean; name: string; setup: string | null }; openai?: { connected: boolean; model: string }; deepseek?: { connected: boolean; model: string }; groq?: { connected: boolean; model: string }; openrouter?: { connected: boolean; model: string }; pollinations?: { connected: boolean; keyless: boolean }; email?: boolean } };
export type ToastInfo = { message: string; type: "success" | "error" | "info" };

export type ApiErrorBody = { error?: string };
export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers || {}) } });
  const result = await response.json().catch(() => ({})) as T & ApiErrorBody;
  if (!response.ok) throw new Error(result?.error || `Request failed (${response.status}).`);
  return result;
}

export const navGroups = [
  { title: "YOUR STUDIO", items: [{ path: "/dashboard", key: "dashboard", label: "Overview", icon: "⌂" }] },
  { title: "HUMANIZER STUDIO", items: [{ path: "/humanizer", key: "humanizer", label: "AI Humanizer", icon: "✳" }] },
  { title: "MEDIA STUDIOS", items: [{ path: "/image-studio", key: "image-studio", label: "Image Studio", icon: "◉" }, { path: "/video-studio", key: "video-studio", label: "Video Studio", icon: "▷" }, { path: "/voiceover", key: "voiceover", label: "Voiceover Studio", icon: "♫" }] },
  { title: "PIXEL_AI CHAT & REASONING", items: [{ path: "/chat", key: "chat", label: "Pixel_ai Chat", icon: "↗" }, { path: "/thinking", key: "thinking", label: "Thinking AI", icon: "◌" }, { path: "/research", key: "research", label: "Research AI", icon: "⌕" }] },
  { title: "YOUR LIBRARY", items: [{ path: "/projects", key: "projects", label: "Projects", icon: "▧" }, { path: "/assets", key: "assets", label: "Asset library", icon: "▦" }, { path: "/storage", key: "storage", label: "Cloud storage", icon: "☁" }] },
  { title: "YOUR ACCOUNT", items: [{ path: "/settings", key: "settings", label: "Settings", icon: "⚙" }] },
];

export const pageTitles: Record<string, { title: string; sub: string }> = {
  dashboard: { title: "Your studio", sub: "A complete overview of all your creative projects, files and activity." },
  humanizer: { title: "Humanizer Studio", sub: "Text rewriter, Humanizer Chat Q&A, and Prompt Humanizer for authentic human voice." },
  "image-studio": { title: "Image Studio", sub: "Turn a thought into a frame with free Pollinations Flux images." },
  "video-studio": { title: "Video Studio", sub: "Generate video from text or from a still image using a Hugging Face Space." },
  voiceover: { title: "Voiceover Studio", sub: "Turn your script into a voice, right here in your browser." },
  chat: { title: "Pixel_ai Chat", sub: "Your intelligent creative partner. Ask questions, brainstorm, or explore ideas." },
  thinking: { title: "Thinking AI", sub: "Structured planning and reasoning. Clear steps, assumptions and risks." },
  research: { title: "Research AI", sub: "Explore questions with linked public citations. No fabricated sources." },
  projects: { title: "Projects", sub: "One home for the ideas, conversations and outputs that belong together." },
  assets: { title: "Asset library", sub: "Everything you’ve saved, in one tidy little place." },
  storage: { title: "Cloud storage", sub: "Your files are private, account-owned and backed by PostgreSQL storage." },
  settings: { title: "Settings", sub: "Your profile, appearance and privacy controls." },
};

export const iconForKind: Record<string, string> = { text: "✳", image: "◉", video: "▷", audio: "♫", chat: "↗", research: "⌕", other: "▧" };
export const stringDate = (date: string | Date | null | undefined) => date ? new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Just now";
export const imageUrl = (asset: Asset) => `/api/assets/${asset.id}/file`;


export const promptHumanizerPresets = [
  {
    title: "Anti-AI Cliché Stripper",
    desc: "Bans overused robotic words ('delve', 'testament to', 'tapestry', 'moreover') and forces natural conversational pacing.",
    template: "Write in a natural, conversational human tone. Avoid robotic AI phrases like 'delve into', 'a testament to', 'the tapestry of', 'it is important to note', and 'furthermore'. Use varied sentence lengths, natural transitions, and relatable analogies."
  },
  {
    title: "Authentic First-Person Storyteller",
    desc: "Instructs AI to write from genuine personal perspective with vulnerability and relatable real-world detail.",
    template: "Adopt the voice of an authentic human practitioner sharing genuine real-world experience. Write in first-person with honest observations, occasional conversational rhythm, and specific practical takeaways."
  },
  {
    title: "Warm Professional Outreach",
    desc: "Strips stiff corporate jargon for warm, human-to-human communication that gets genuine replies.",
    template: "Write a warm, concise human-to-human email. Sound like a thoughtful colleague rather than a generic marketing bot. Be direct, respectful of time, and clear about the value without high-pressure sales jargon."
  },
  {
    title: "Engaging Newsletter / Hook",
    desc: "Crafts natural curiosity and conversational flow for blogs, newsletters and social content without cringe.",
    template: "Write an engaging, conversational piece that hooks the reader naturally. Lead with a relatable human insight, maintain an active voice, and break complex points into punchy, memorable sentences."
  },
  {
    title: "Clear Academic without Stiff Jargon",
    desc: "Maintains high intellectual depth while replacing inflated academic fluff with crisp, accessible human explanations.",
    template: "Explain this topic with rigorous accuracy and intellectual clarity, but use clean, accessible human prose. Eliminate unnecessary academic pretension and dense filler phrases."
  }
];

export function PageHeading({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>;
}
export function EmptyState({ icon = "✳", title, text, action }: { icon?: string; title: string; text: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{text}</p>{action}</div>;
}
