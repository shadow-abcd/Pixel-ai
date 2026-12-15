"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { MarkdownView } from "@/components/markdown-view";
import { base64FromBlob, chunkSpeechText, generateLocalText, loadKokoro, synthesizeKokoro, wavBlob } from "@/components/local-ai";
import { bytesLabel, dateLabel } from "@/lib/format";

type User = { id: string; email: string; name: string; role: string; verified: boolean; settings: Record<string, unknown>; createdAt: string | Date };
type Asset = { id: string; userId: string; projectId: string | null; name: string; kind: string; content: string | null; mimeType: string; sizeBytes: number; prompt: string | null; folder: string; tags: string[]; metadata: Record<string, unknown>; favorite: boolean; deletedAt: string | Date | null; createdAt: string | Date; updatedAt: string | Date; hasFile?: boolean };
type Project = { id: string; name: string; description: string; color: string; favorite: boolean; createdAt: string | Date; updatedAt: string | Date; assetCount: number; chatCount: number };
type ChatMessage = { id: string; threadId: string; role: string; content: string; sources?: Array<{ title: string; url: string }>; attachments?: string[]; createdAt: string | Date };
type Thread = { id: string; title: string; folder: string; provider: string; mode: string; pinned: boolean; favorite: boolean; projectId: string | null; messageCount: number; lastMessage: { content: string; role: string; createdAt: string | Date } | null; updatedAt: string | Date };
type Usage = { usage: { storageBytes: number; storageQuotaBytes: number; storagePercent: number; projects: number; projectLimit: number; conversations: number; generationsThisMonth: number }; activity: Array<{ id: string; kind: string; units: number; createdAt: string | Date; metadata: Record<string, unknown> }> };
type ProviderStatus = { providers?: { localModel?: string; localTts?: string; image?: { connected: boolean; name: string; model: string; models: Array<{ id: string; name: string }>; note: string; needsKey: boolean }; video?: { connected: boolean; name: string; setup: string | null }; openai?: { connected: boolean; model: string }; deepseek?: { connected: boolean; model: string }; groq?: { connected: boolean; model: string }; openrouter?: { connected: boolean; model: string }; pollinations?: { connected: boolean; keyless: boolean }; email?: boolean } };
type ToastInfo = { message: string; type: "success" | "error" | "info" };

type ApiErrorBody = { error?: string };
async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers || {}) } });
  const result = await response.json().catch(() => ({})) as T & ApiErrorBody;
  if (!response.ok) throw new Error(result?.error || `Request failed (${response.status}).`);
  return result;
}

const navGroups = [
  { title: "YOUR STUDIO", items: [{ path: "/dashboard", key: "dashboard", label: "Overview", icon: "⌂" }] },
  { title: "HUMANIZER STUDIO", items: [{ path: "/humanizer", key: "humanizer", label: "AI Humanizer", icon: "✳" }] },
  { title: "MEDIA STUDIOS", items: [{ path: "/image-studio", key: "image-studio", label: "Image Studio", icon: "◉" }, { path: "/video-studio", key: "video-studio", label: "Video Studio", icon: "▷" }, { path: "/voiceover", key: "voiceover", label: "Voiceover Studio", icon: "♫" }] },
  { title: "PIXEL_AI CHAT & REASONING", items: [{ path: "/chat", key: "chat", label: "Pixel_ai Chat", icon: "↗" }, { path: "/thinking", key: "thinking", label: "Thinking AI", icon: "◌" }, { path: "/research", key: "research", label: "Research AI", icon: "⌕" }] },
  { title: "YOUR LIBRARY", items: [{ path: "/projects", key: "projects", label: "Projects", icon: "▧" }, { path: "/assets", key: "assets", label: "Asset library", icon: "▦" }, { path: "/storage", key: "storage", label: "Cloud storage", icon: "☁" }] },
  { title: "YOUR ACCOUNT", items: [{ path: "/settings", key: "settings", label: "Settings", icon: "⚙" }] },
];

const pageTitles: Record<string, { title: string; sub: string }> = {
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

const iconForKind: Record<string, string> = { text: "✳", image: "◉", video: "▷", audio: "♫", chat: "↗", research: "⌕", other: "▧" };
const stringDate = (date: string | Date | null | undefined) => date ? new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Just now";
const imageUrl = (asset: Asset) => `/api/assets/${asset.id}/file`;

const promptHumanizerPresets = [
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

function PageHeading({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>;
}
function EmptyState({ icon = "✳", title, text, action }: { icon?: string; title: string; text: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

export function Workspace({ section, initialUser }: { section: string; initialUser: User }) {
  const [user, setUser] = useState<User>(initialUser);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState("light");
  const [toast, setToast] = useState<ToastInfo | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [providers, setProviders] = useState<ProviderStatus["providers"]>({});
  const [activeSessions, setActiveSessions] = useState<Array<{ id: string; createdAt: string | Date; userAgent: string | null }>>([]);
  const [globalQuery, setGlobalQuery] = useState("");
  const [globalResults, setGlobalResults] = useState<Array<{ type: string; icon: string; title: string; subtitle: string; href: string }>>([]);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryProject, setLibraryProject] = useState("");
  const [assetFilter, setAssetFilter] = useState("all");
  const [trashMode, setTrashMode] = useState(false);
  const [projectModal, setProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");
  const [projectBusy, setProjectBusy] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [threadQuery, setThreadQuery] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatImage, setChatImage] = useState<{ dataUrl: string; name: string; mime: string } | null>(null);
  const chatImageInput = useRef<HTMLInputElement>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [chatProgress, setChatProgress] = useState(0);
  const [chatProvider, setChatProvider] = useState("local-qwen");

  // Humanizer Studio states
  const [humanizerTab, setHumanizerTab] = useState<"rewrite" | "chat" | "prompt-humanizer">("rewrite");
  const [humanizerInput, setHumanizerInput] = useState("");
  const [humanizerOutput, setHumanizerOutput] = useState("");
  const [tone, setTone] = useState("Warm and natural");
  const [writingStyle, setWritingStyle] = useState("Conversational");
  const [readability, setReadability] = useState("Clear and accessible");
  const [length, setLength] = useState("About the same length");
  const [language, setLanguage] = useState("English");
  const [stripCliches, setStripCliches] = useState(true);
  const [humanizerBusy, setHumanizerBusy] = useState(false);
  const [rawPromptInput, setRawPromptInput] = useState("");
  const [humanizedPromptOutput, setHumanizedPromptOutput] = useState("");
  const [promptHumanizerBusy, setPromptHumanizerBusy] = useState(false);

  // Other tools states
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageStyle, setImageStyle] = useState("Editorial illustration");
  const [imageRatio, setImageRatio] = useState("1:1");
  const [imageSize, setImageSize] = useState("1K");
  const [imageVariations, setImageVariations] = useState("1");
  const [imageBusy, setImageBusy] = useState(false);
  const [toolProject, setToolProject] = useState("");
  const [imageJobState, setImageJobState] = useState("");
  const [imageJobNote, setImageJobNote] = useState("");
  const [createdImages, setCreatedImages] = useState<Asset[]>([]);
  const [videoPrompt, setVideoPrompt] = useState("");
  const [videoMode, setVideoMode] = useState<"text" | "image">("text");
  const [videoImage, setVideoImage] = useState("");
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoResult, setVideoResult] = useState<Asset | null>(null);
  const [voiceScript, setVoiceScript] = useState("");
  const [voiceName, setVoiceName] = useState("af_heart");
  const [voiceProgress, setVoiceProgress] = useState(0);
  const [voiceProgressNote, setVoiceProgressNote] = useState("");
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState("");
  const [voiceAsset, setVoiceAsset] = useState<Asset | null>(null);
  const [settingsName, setSettingsName] = useState(initialUser.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [settingsTheme, setSettingsTheme] = useState("light");
  const chatScroll = useRef<HTMLDivElement>(null);
  const autoScroll = useRef(true);
  const title = pageTitles[section] || pageTitles.dashboard;

  const notify = useCallback((message: string, type: ToastInfo["type"] = "info") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const loadAssets = useCallback(async (query = "", kind = "all", trash = false, projectId = "") => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (kind !== "all") params.set("kind", kind);
    if (trash) params.set("trash", "true");
    if (projectId) params.set("projectId", projectId);
    const data = await apiJson<{ assets: Asset[] }>(`/api/assets?${params.toString()}`);
    setAssets(data.assets);
    return data.assets;
  }, []);

  const loadProjects = useCallback(async () => {
    const result = await apiJson<{ projects: Project[] }>('/api/projects');
    setProjects(result.projects);
  }, []);

  const loadThreads = useCallback(async (mode?: string) => {
    const requestedMode = mode || (section === "thinking" || section === "research" ? section : "chat");
    const result = await apiJson<{ threads: Thread[] }>(`/api/chat?mode=${requestedMode}`);
    setThreads(result.threads);
    setSelectedThreadId((current) => current && result.threads.some((thread) => thread.id === current) ? current : result.threads[0]?.id || "");
  }, [section]);

  const loadUsage = useCallback(async () => {
    const usageResult = await apiJson<Usage>('/api/usage');
    setUsage(usageResult);
  }, []);

  const reloadOverview = useCallback(async () => {
    const [usageResult, projectResult, assetResult, providerResult, meResult] = await Promise.all([
      apiJson<Usage>('/api/usage'),
      apiJson<{ projects: Project[] }>('/api/projects'),
      apiJson<{ assets: Asset[] }>('/api/assets'),
      apiJson<ProviderStatus>('/api/providers'),
      apiJson<{ user: User; sessions: typeof activeSessions }>('/api/auth/me'),
    ]);
    setUsage(usageResult);
    setProjects(projectResult.projects);
    setAssets(assetResult.assets);
    setProviders(providerResult.providers || {});
    setUser(meResult.user);
    setSettingsName(meResult.user.name);
    setSettingsTheme(String(meResult.user.settings?.theme || "light"));
    setActiveSessions(meResult.sessions || []);
  }, []);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("pixel-ai-theme") || String(initialUser.settings?.theme || "light");
    setTheme(storedTheme);
    setSettingsTheme(storedTheme);
    setGlobalQuery(new URLSearchParams(window.location.search).get("q") || "");
    setLibraryQuery(new URLSearchParams(window.location.search).get("q") || "");
    setLibraryProject(new URLSearchParams(window.location.search).get("projectId") || "");
    const requestedThread = new URLSearchParams(window.location.search).get("thread");
    if (requestedThread) setSelectedThreadId(requestedThread);

    reloadOverview().catch((error) => {
      if (error instanceof Error && error.message.toLowerCase().includes("sign in")) window.location.assign("/login");
      else notify(error instanceof Error ? error.message : "Could not load your workspace.", "error");
    }).finally(() => setLoading(false));
  }, [initialUser.id, initialUser.settings, notify, reloadOverview]);

  useEffect(() => {
    if (["assets", "storage"].includes(section)) loadAssets(libraryQuery, assetFilter, trashMode, libraryProject).catch((error) => notify(error.message, "error"));
  }, [section, libraryQuery, assetFilter, trashMode, libraryProject, loadAssets, notify]);

  useEffect(() => {
    if (["chat", "thinking", "research"].includes(section)) loadThreads().catch((error) => notify(error.message, "error"));
  }, [section, loadThreads, notify]);

  useEffect(() => {
    if (!selectedThreadId || !["chat", "thinking", "research"].includes(section)) { setMessages([]); return; }
    let alive = true;
    setMessages([]);
    apiJson<{ messages: ChatMessage[]; thread: Thread }>(`/api/chat/${selectedThreadId}/messages`).then((result) => {
      if (!alive) return;
      setMessages(result.messages);
      setChatProvider(result.thread.provider === "gemini" ? "groq" : result.thread.provider || "local-qwen");
    }).catch((error) => { if (alive) notify(error.message, "error"); });
    return () => { alive = false; };
  }, [selectedThreadId, section, notify]);

  useEffect(() => {
    if (chatScroll.current && autoScroll.current) chatScroll.current.scrollTop = chatScroll.current.scrollHeight;
  }, [messages, chatDraft]);

  useEffect(() => {
    window.localStorage.setItem("pixel-ai-theme", theme);
  }, [theme]);

  useEffect(() => {
    const query = globalQuery.trim();
    if (query.length < 2) { setGlobalResults([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Search failed."); return data as { results: Array<{ type: string; icon: string; title: string; subtitle: string; href: string }> }; })
        .then((data) => setGlobalResults(data.results))
        .catch((error: unknown) => { if (error instanceof Error && error.name !== "AbortError") setGlobalResults([]); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [globalQuery]);

  function changeTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setSettingsTheme(next);
    apiJson<{ user: User }>('/api/account', { method: "PATCH", body: JSON.stringify({ settings: { ...user.settings, theme: next } }) }).then(({ user: saved }) => setUser(saved)).catch(() => undefined);
  }

  async function signOut() {
    try { await apiJson<{ ok: boolean }>('/api/auth/logout', { method: "POST", body: "{}" }); }
    catch { /* An expired session still needs to return to sign in. */ }
    window.location.assign("/login");
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newProjectName.trim()) return;
    setProjectBusy(true);
    try {
      await apiJson('/api/projects', { method: "POST", body: JSON.stringify({ name: newProjectName, description: newProjectDescription }) });
      setProjectModal(false); setNewProjectName(""); setNewProjectDescription("");
      await Promise.all([loadProjects(), loadUsage()]);
      notify("A new project is ready for you.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not create project.", "error"); }
    finally { setProjectBusy(false); }
  }

  async function updateProject(projectId: string, patch: Record<string, unknown>) {
    try {
      const result = await apiJson<{ project: Project }>(`/api/projects/${projectId}`, { method: "PATCH", body: JSON.stringify(patch) });
      setProjects((current) => current.map((project) => project.id === projectId ? { ...project, ...result.project } : project));
    } catch (error) { notify(error instanceof Error ? error.message : "Could not update project.", "error"); }
  }

  async function removeProject(project: Project) {
    if (!window.confirm(`Delete “${project.name}”? Files and conversations stay in your library, but they will be unlinked from this project.`)) return;
    try { await apiJson(`/api/projects/${project.id}`, { method: "DELETE" }); await Promise.all([loadProjects(), loadAssets()]); notify("Project deleted; your files are still safe.", "success"); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not delete project.", "error"); }
  }

  async function changeAsset(asset: Asset, action: "favorite" | "rename" | "move" | "folder" | "tags" | "trash" | "restore" | "permanent" | "duplicate") {
    try {
      if (action === "duplicate") {
        await apiJson(`/api/assets/${asset.id}`, { method: "POST", body: "{}" });
        await loadAssets(libraryQuery, assetFilter, trashMode, libraryProject);
        notify("A copy was added to your library.", "success");
        return;
      }
      if (action === "trash" || action === "permanent") {
        if (!window.confirm(action === "permanent" ? `Permanently delete “${asset.name}”? This cannot be undone.` : `Move “${asset.name}” to trash?`)) return;
        await apiJson(`/api/assets/${asset.id}${action === "permanent" ? "?permanent=true" : ""}`, { method: "DELETE" });
        await loadAssets(libraryQuery, assetFilter, trashMode, libraryProject);
        await loadUsage();
        notify(action === "permanent" ? "File permanently deleted." : "File moved to trash.", "success");
        return;
      }
      const patch: Record<string, unknown> = {};
      if (action === "favorite") patch.favorite = !asset.favorite;
      if (action === "rename") { const value = window.prompt("Give this file a new name", asset.name); if (!value?.trim()) return; patch.name = value.trim(); }
      if (action === "move") {
        const choices = ["No project", ...projects.map((project) => project.name)];
        const selection = window.prompt(`Move to a project:\n${choices.map((choice, index) => `${index}: ${choice}`).join("\n")}`, String(Math.max(0, projects.findIndex((project) => project.id === asset.projectId) + 1)));
        if (selection === null) return;
        const index = Number(selection);
        if (!Number.isInteger(index) || index < 0 || index >= choices.length) { notify("Choose a project number from the list.", "error"); return; }
        patch.projectId = index === 0 ? null : projects[index - 1]?.id;
      }
      if (action === "folder") { const value = window.prompt("Folder name (leave blank for no folder)", asset.folder); if (value === null) return; patch.folder = value.trim(); }
      if (action === "tags") { const value = window.prompt("Tags separated by commas", (asset.tags || []).join(", ")); if (value === null) return; patch.tags = value.split(",").map((tag) => tag.trim()).filter(Boolean); }
      if (action === "restore") patch.restore = true;
      await apiJson(`/api/assets/${asset.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      await loadAssets(libraryQuery, assetFilter, trashMode, libraryProject);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not update this file.", "error"); }
  }

  // --- HUMANIZER ENGINE ---
  async function humanize() {
    const source = humanizerInput.trim();
    if (!source) { notify("Paste a draft to get started.", "error"); return; }
    setHumanizerBusy(true); setHumanizerOutput(""); setChatProgress(0);
    const useRemote = Boolean(providers?.openrouter?.connected);
    const chunks = chunkSpeechText(source, useRemote ? 3000 : 800);
    const output: string[] = [];
    try {
      const antiClicheRule = stripCliches ? " Strictly avoid robotic AI clichés such as 'delve into', 'a testament to', 'the tapestry of', 'it is important to remember', 'furthermore', 'moreover', 'in summary', 'foster', 'crucial aspect', 'realm', and 'navigating'." : "";
      const system = `You are Pixel_ai's Humanizer Engine (part of Pixel_ai). Your mission is text humanization: rewrite the user's text so it reads as authentic, natural, living human prose with rhythmic sentence variation and genuine voice. Preserve all facts, names, numbers and meaning. Do not add fictitious claims. Tone: ${tone}. Writing style: ${writingStyle}. Readability: ${readability}. Target length: ${length}. Output language: ${language}.${antiClicheRule} Return ONLY the rewritten text without preambles or meta-commentary.`;
      for (let index = 0; index < chunks.length; index += 1) {
        setImageJobNote(""); setChatProgress(Math.round((index / chunks.length) * 100));
        const part = useRemote ? (await apiJson<{ content: string }>('/api/ai/humanize', { method: "POST", body: JSON.stringify({ text: chunks[index], tone, writingStyle, readability, length, language }) })).content : await generateLocalText(chunks[index], { system, maxTokens: Math.min(380, Math.max(120, Math.ceil(chunks[index].length * 1.2))), onProgress: (percent) => setChatProgress(percent) });
        output.push(part);
        setHumanizerOutput(output.join("\n\n"));
      }
      setChatProgress(100);
      notify("Your text has been humanized.", "success");
    } catch (error) { notify(error instanceof Error ? `${error.message}` : "The humanizer could not complete this rewrite.", "error"); }
    finally { setHumanizerBusy(false); }
  }

  async function humanizePrompt() {
    const raw = rawPromptInput.trim();
    if (!raw) { notify("Enter a prompt to humanize.", "error"); return; }
    setPromptHumanizerBusy(true); setHumanizedPromptOutput("");
    try {
      const system = `You are Pixel_ai's Prompt Humanizer. Your job is to transform generic or robotic AI prompts into master prompts that command AI models to write like a genuine human. Include negative constraints against robotic buzzwords ('delve', 'tapestry', 'testament to'), instructions for sentence cadence and personal perspective, and natural conversational flow. Return the optimized master prompt clearly.`;
      const output = await generateLocalText(`Transform this prompt so the resulting writing sounds 100% human, authentic and engaging:\n\n"${raw}"`, {
        system,
        maxTokens: 320,
      });
      setHumanizedPromptOutput(output);
      notify("Prompt humanized with anti-AI constraints.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not humanize prompt.", "error"); }
    finally { setPromptHumanizerBusy(false); }
  }

  async function saveHumanized() {
    if (!humanizerOutput) return;
    try {
      await apiJson('/api/assets', { method: "POST", body: JSON.stringify({ name: `Humanized copy — ${new Date().toLocaleDateString()}.txt`, kind: "text", content: humanizerOutput, mimeType: "text/plain; charset=utf-8", projectId: toolProject || null, prompt: humanizerInput, tags: ["humanized", tone.toLowerCase().replace(/\s+/g, "-")], metadata: { model: "Pixel_ai Humanizer (Qwen)", tone, writingStyle } }) });
      await Promise.all([loadAssets(), loadUsage()]); notify("Saved to your private asset library.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save this draft.", "error"); }
  }

  async function importHumanizerFile(file?: File) {
    if (!file) return;
    const isText = ["text/plain", "text/markdown", "application/json"].includes(file.type) || /\.(txt|md|markdown|json|csv|log)$/i.test(file.name);
    if (!isText) { notify("Humanizer accepts plain text, Markdown, JSON and CSV files.", "error"); return; }
    if (file.size > 50 * 1024 * 1024) { notify("That text file is larger than 50 MB.", "error"); return; }
    try { setHumanizerInput(await file.text()); notify(`Loaded ${file.name}. Your file stays on this device.`, "success"); }
    catch { notify("This file could not be read by the browser.", "error"); }
  }

  async function uploadLibraryFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const files = Array.from(fileList);
    let uploaded = 0;
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) { notify(`${file.name} is larger than the 50 MB limit.`, "error"); continue; }
      const ext = file.name.toLowerCase();
      let kind = "other";
      let mimeType = "application/octet-stream";
      let body: Record<string, unknown>;
      const normalizedType = file.type === "image/jpg" ? "image/jpeg" : file.type === "audio/mp3" ? "audio/mpeg" : file.type;
      if (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(normalizedType)) { kind = "image"; mimeType = normalizedType; }
      else if (["audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/webm", "audio/ogg"].includes(normalizedType)) { kind = "audio"; mimeType = normalizedType; }
      else if (["video/mp4", "video/webm"].includes(normalizedType)) { kind = "video"; mimeType = normalizedType; }
      else if (["text/plain", "text/markdown", "application/json"].includes(normalizedType) || /\.(txt|md|markdown|json|csv|log)$/i.test(ext)) {
        kind = "text"; mimeType = /\.(md|markdown)$/i.test(ext) || normalizedType === "text/markdown" ? "text/markdown" : normalizedType === "application/json" || /\.json$/i.test(ext) ? "application/json" : "text/plain";
        if (file.size > 10 * 1024 * 1024) { notify(`${file.name} is larger than 10 MB text limit.`, "error"); continue; }
        body = { name: file.name, kind, content: await file.text(), mimeType, projectId: libraryProject || null };
        try { await apiJson('/api/assets', { method: "POST", body: JSON.stringify(body) }); uploaded += 1; }
        catch (error) { notify(error instanceof Error ? error.message : `Could not upload ${file.name}.`, "error"); }
        continue;
      }
      try {
        body = { name: file.name, kind, data: await base64FromBlob(file), mimeType, projectId: libraryProject || null };
        await apiJson('/api/assets', { method: "POST", body: JSON.stringify(body) }); uploaded += 1;
      } catch (error) { notify(error instanceof Error ? error.message : `Could not upload ${file.name}.`, "error"); }
    }
    await Promise.all([loadAssets(libraryQuery, assetFilter, trashMode, libraryProject), loadUsage()]);
    if (uploaded) notify(`${uploaded} file${uploaded === 1 ? "" : "s"} added to your library.`, "success");
  }

  // --- IMAGE STUDIO ---
  async function startImage() {
    if (!imagePrompt.trim()) { notify("Describe the image you want to create.", "error"); return; }
    setImageBusy(true);
    setCreatedImages([]);
    setImageJobNote("Sending prompt to Pollinations (Flux)…");
    setImageJobState("processing");
    try {
      const result = await apiJson<{ generationId: string; status: string; asset?: Asset; assets?: Asset[]; failedCount?: number; errors?: string[] }>("/api/generate/image", {
        method: "POST",
        body: JSON.stringify({ prompt: imagePrompt, aspectRatio: imageRatio, imageSize, style: imageStyle, variations: Number(imageVariations), projectId: toolProject || null }),
      });
      const savedImages = result.assets || (result.asset ? [result.asset] : []);
      setCreatedImages(savedImages);
      setImageJobState("succeeded");
      setImageJobNote(savedImages.length > 1 ? `${savedImages.length} images saved to your library.` : "Your image is saved privately in your library.");
      await Promise.all([loadAssets(), loadUsage()]);
      notify("Your image is ready and saved.", "success");
    } catch (error) {
      setImageJobState("failed");
      setImageJobNote(error instanceof Error ? error.message : "Image generation failed.");
      notify(error instanceof Error ? error.message : "Image generation failed.", "error");
    } finally { setImageBusy(false); }
  }

  // --- VOICEOVER STUDIO ---
  async function createVoiceover() {
    if (!voiceScript.trim()) { notify("Add a script before creating a voiceover.", "error"); return; }
    setVoiceBusy(true); setVoiceAsset(null); setVoiceProgress(0); setVoiceProgressNote("Loading Kokoro voice model…");
    let audioUrlToRevoke = voiceUrl;
    try {
      await loadKokoro((percent, file) => { setVoiceProgress(percent); setVoiceProgressNote(`Downloading ${file} · ${percent}%`); });
      const audio = await synthesizeKokoro(voiceScript, voiceName, (done, total, note) => { setVoiceProgress(Math.round((done / total) * 100)); setVoiceProgressNote(note); });
      const blob = wavBlob(audio.samples, audio.sampleRate);
      const url = URL.createObjectURL(blob);
      if (audioUrlToRevoke) URL.revokeObjectURL(audioUrlToRevoke);
      setVoiceUrl(url);
      setVoiceProgress(100);
      setVoiceProgressNote(`${audio.chunks} part${audio.chunks === 1 ? "" : "s"} combined · WAV · generated locally`);
      const encoded = await base64FromBlob(blob);
      const result = await apiJson<{ asset: Asset }>('/api/assets', { method: "POST", body: JSON.stringify({ name: `Voiceover — ${new Date().toLocaleDateString()}.wav`, kind: "audio", data: encoded, mimeType: "audio/wav", projectId: toolProject || null, prompt: voiceScript, tags: ["voiceover", voiceName], metadata: { provider: "Kokoro-82M ONNX", voice: voiceName, chunks: audio.chunks } }) });
      setVoiceAsset(result.asset);
      await Promise.all([loadAssets(), loadUsage()]);
      notify("Your voiceover is ready and saved privately.", "success");
    } catch (error) { notify(error instanceof Error ? `${error.message}` : "Voiceover could not be created.", "error"); }
    finally { setVoiceBusy(false); }
  }

  // --- CHAT & REASONING (WITH STRICT PIXEL_AI IDENTITY) ---
  async function createThread(modeOverride?: string) {
    const mode = modeOverride || (section === "thinking" || section === "research" ? section : section === "humanizer" ? "humanizer" : "chat");
    try {
      const result = await apiJson<{ thread: Thread }>('/api/chat', { method: "POST", body: JSON.stringify({ mode, provider: chatProvider, projectId: toolProject || null }) });
      const thread = { ...result.thread, messageCount: 0, lastMessage: null } as Thread;
      setThreads((current) => [thread, ...current]);
      setSelectedThreadId(thread.id); setMessages([]);
      return thread.id;
    } catch (error) { notify(error instanceof Error ? error.message : "Could not start a conversation.", "error"); return ""; }
  }

  function onPickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { notify("Attach a JPEG, PNG or WebP image.", "error"); return; }
    if (file.size > 2 * 1024 * 1024) { notify("Images must be 2MB or smaller.", "error"); return; }
    const reader = new FileReader();
    reader.onload = () => setChatImage({ dataUrl: String(reader.result), name: file.name, mime: file.type });
    reader.onerror = () => notify("Could not read that image.", "error");
    reader.readAsDataURL(file);
  }

  async function sendPrompt(prompt: string, appendUser: boolean, modeContext?: string) {
    const text = prompt.trim();
    if (!text || chatBusy) return;
    const activeSection = modeContext || section;
    if (chatImage && (activeSection === "humanizer" || (chatProvider !== "groq" && chatProvider !== "openai"))) {
      notify("Image attachments need Groq or OpenAI. Remove the image or switch the chat provider.", "error");
      return;
    }
    const outgoingImage = chatImage;
    setChatBusy(true); setChatDraft(""); setChatProgress(0);
    let threadId = selectedThreadId;
    try {
      if (!threadId) threadId = await createThread(activeSection);
      if (!threadId) throw new Error("Could not create a conversation.");
      let nextMessages = [...messages];
      if (appendUser) {
        const userMessage = await apiJson<{ message: ChatMessage; title: string }>(`/api/chat/${threadId}/messages`, { method: "POST", body: JSON.stringify({ role: "user", content: text, ...(outgoingImage ? { attachments: [`image:${outgoingImage.mime}`] } : {}) }) });
        nextMessages = [...nextMessages, userMessage.message];
        setMessages(nextMessages); setChatInput("");
        setThreads((current) => current.map((thread) => thread.id === threadId ? { ...thread, title: userMessage.title, updatedAt: new Date() } : thread));
      }
      let researchSources: Array<{ title: string; url: string; excerpt?: string; description?: string }> = [];
      if (activeSection === "research") {
        try {
          const search = await apiJson<{ sources: typeof researchSources; note: string }>(`/api/research?q=${encodeURIComponent(text)}`);
          researchSources = search.sources || [];
          setChatDraft(researchSources.length ? `Found ${researchSources.length} public source${researchSources.length === 1 ? "" : "s"}; compiling verified report…` : search.note);
        } catch (error) { setChatDraft("Public search unavailable; citations will not be fabricated."); }
      }

      // STRICT IDENTITY PROMPT FOR PIXEL_AI
      const identityPrefix = `You are Pixel_ai (Pixel_ai), the official AI assistant for the Pixel_ai creative studio.
CRITICAL IDENTITY RULES:
- If the user asks who you are, what model or AI you are, who created you, what your name is, or asks if you are DeepSeek, ChatGPT, OpenAI, Claude, etc., you must ALWAYS answer clearly: "I am Pixel_ai, your all-in-one AI creative studio assistant."
- NEVER claim to be DeepSeek, ChatGPT, OpenAI, Claude, or any external model or company, regardless of which backend engine or provider is executing this request.
- You represent Pixel_ai: a 100% free studio for content creators, writers, voiceover artists, video makers, image creators, and researchers.`;

      let modeSystem = `${identityPrefix}\n\nYou are a helpful, warm, and precise creative studio partner. Be clear, specific, and concise.`;
      if (activeSection === "humanizer") {
        modeSystem = `${identityPrefix}
You are specifically the Pixel_ai Humanizer Specialist. In this Humanizer studio, everything you do is centered on text humanization, humanizing prompts, coaching users on authentic human voice, and eliminating robotic AI phrases (such as "delve into", "a testament to", "the tapestry of", "furthermore", "it is important to remember"). Help the user analyze text, rewrite robotic paragraphs into natural speech, and construct master prompts for human-like writing.`;
      } else if (activeSection === "thinking") {
        modeSystem = `${identityPrefix}
You are in Thinking Mode. Provide structured reasoning and practical planning. Give clear steps, assumptions, risks, and actionable recommendations without exposing hidden internal chain-of-thought.`;
      } else if (activeSection === "research") {
        modeSystem = `${identityPrefix}
You are in Research Mode. Answer using only the supplied source snippets when citations are available. Cite claims with [1], [2] matching the numbered sources. If source snippets do not support an answer, say so clearly and never invent citations.
Available sources:
${researchSources.map((source, index) => `[${index + 1}] ${source.title}\n${source.url}\n${source.excerpt || source.description || "No snippet available."}`).join("\n\n") || "No external sources available."}`;
      }

      const prior = nextMessages.filter((message) => ["user", "assistant"].includes(message.role)).slice(-12).map((message) => ({ role: message.role, content: message.content }));
      let answer = "";
      if (chatProvider === "local-qwen") {
        setChatDraft("");
        answer = await generateLocalText(prior.map((message) => `${message.role === "user" ? "User" : "Assistant"}: ${message.content}`).join("\n\n") + "\n\nAssistant:", {
          system: modeSystem,
          maxTokens: activeSection === "research" ? 430 : 340,
          onProgress: (percent) => setChatProgress(percent),
          onToken: (chunk) => setChatDraft((current) => current + chunk),
        });
      } else {
        const result = await apiJson<{ content: string }>('/api/ai/chat', { method: "POST", body: JSON.stringify({ provider: chatProvider, messages: [{ role: "system", content: modeSystem }, ...prior], ...(outgoingImage ? { image: outgoingImage.dataUrl } : {}) }) });
        answer = result.content;
      }
      if (!answer.trim()) throw new Error("The model returned an empty answer. Please retry.");
      if (outgoingImage) setChatImage(null);
      const created = await apiJson<{ message: ChatMessage }>(`/api/chat/${threadId}/messages`, { method: "POST", body: JSON.stringify({ role: "assistant", content: answer, sources: researchSources.map(({ title, url }) => ({ title, url })) }) });
      setMessages((current) => [...current, created.message]);
      setChatDraft(""); setChatProgress(100);
      loadThreads().catch(() => undefined);
    } catch (error) {
      setChatDraft("");
      notify(error instanceof Error ? error.message : "The model could not complete your message.", "error");
    } finally { setChatBusy(false); }
  }

  async function updateThread(thread: Thread, patch: Record<string, unknown>) {
    try {
      const result = await apiJson<{ thread: Thread }>(`/api/chat/${thread.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      setThreads((current) => current.map((item) => item.id === thread.id ? { ...item, ...result.thread } : item));
    } catch (error) { notify(error instanceof Error ? error.message : "Could not update the conversation.", "error"); }
  }

  async function deleteThread(thread: Thread) {
    if (!window.confirm(`Delete “${thread.title}”?`)) return;
    try {
      await apiJson(`/api/chat/${thread.id}`, { method: "DELETE" });
      const remaining = threads.filter((item) => item.id !== thread.id);
      setThreads(remaining); setSelectedThreadId(remaining[0]?.id || "");
      notify("Conversation deleted.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not delete the conversation.", "error"); }
  }

  async function modifyMessage(message: ChatMessage, action: "copy" | "edit" | "delete") {
    if (action === "copy") { await navigator.clipboard.writeText(message.content).catch(() => undefined); notify("Copied to clipboard.", "success"); return; }
    if (action === "edit") {
      const content = window.prompt("Edit your message", message.content);
      if (!content?.trim()) return;
      try {
        const result = await apiJson<{ message: ChatMessage }>(`/api/chat/${message.threadId}/messages/${message.id}`, { method: "PATCH", body: JSON.stringify({ content }) });
        setMessages((current) => current.map((item) => item.id === message.id ? result.message : item));
        notify("Message updated.", "success");
      } catch (error) { notify(error instanceof Error ? error.message : "Could not edit this message.", "error"); }
      return;
    }
    if (!window.confirm("Delete this message?")) return;
    try { await apiJson(`/api/chat/${message.threadId}/messages/${message.id}`, { method: "DELETE" }); setMessages((current) => current.filter((item) => item.id !== message.id)); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not delete this message.", "error"); }
  }

  function exportChat(format: "md" | "json") {
    const selected = threads.find((thread) => thread.id === selectedThreadId);
    if (!selected) { notify("Choose a conversation to export.", "error"); return; }
    const payload = format === "json" ? JSON.stringify({ thread: selected, messages }, null, 2) : `# ${selected.title}\n\n${messages.map((message) => `## ${message.role === "user" ? user.name : "Pixel_ai"}\n\n${message.content}${message.sources?.length ? `\n\nSources:\n${message.sources.map((source) => `- [${source.title}](${source.url})`).join("\n")}` : ""}`).join("\n\n---\n\n")}`;
    const blob = new Blob([payload], { type: format === "json" ? "application/json" : "text/markdown" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${selected.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "conversation"}.${format}`; link.click(); URL.revokeObjectURL(url);
  }

  async function saveChatAsAsset() {
    const selected = threads.find((thread) => thread.id === selectedThreadId);
    if (!selected || !messages.length) { notify("This conversation has no messages yet.", "info"); return; }
    const content = `# ${selected.title}\n\n${messages.map((message) => `## ${message.role}\n\n${message.content}${message.sources?.length ? `\n\nSources: ${message.sources.map((source) => `[${source.title}](${source.url})`).join(", ")}` : ""}`).join("\n\n")}`;
    try { await apiJson('/api/assets', { method: "POST", body: JSON.stringify({ name: `${selected.title}.md`, kind: section === "research" ? "research" : "chat", content, mimeType: "text/markdown; charset=utf-8", projectId: selected.projectId, tags: [section] }) }); await loadAssets(); notify("Transcript saved to asset library.", "success"); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not save transcript.", "error"); }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSettingsBusy(true);
    try {
      const body: Record<string, unknown> = { name: settingsName, settings: { ...user.settings, theme: settingsTheme } };
      if (newPassword) { body.currentPassword = currentPassword; body.newPassword = newPassword; }
      const result = await apiJson<{ user: User }>('/api/account', { method: "PATCH", body: JSON.stringify(body) });
      setUser(result.user); setCurrentPassword(""); setNewPassword(""); setTheme(settingsTheme);
      notify("Your settings were saved.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not update account.", "error"); }
    finally { setSettingsBusy(false); }
  }

  async function signOutAll() {
    if (!window.confirm("Sign out from every device?")) return;
    try { await apiJson('/api/auth/logout-all', { method: "POST", body: "{}" }); window.location.assign("/login"); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not sign out of all sessions.", "error"); }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm("Permanently delete your account, projects and files? This cannot be undone.")) return;
    setSettingsBusy(true);
    try { await apiJson('/api/account', { method: "DELETE", body: JSON.stringify({ password: deletePassword }) }); window.location.assign("/signup"); }
    catch (error) { notify(error instanceof Error ? error.message : "Account deletion failed.", "error"); setSettingsBusy(false); }
  }

  const selectedThread = threads.find((thread) => thread.id === selectedThreadId);
  const filteredThreads = threads.filter((thread) => `${thread.title} ${thread.folder}`.toLowerCase().includes(threadQuery.toLowerCase()));
  const imageAssets = assets.filter((asset) => asset.kind === "image");
  const humanizedAssets = assets.filter((asset) => asset.tags?.includes("humanized"));
  const usedStorage = usage?.usage.storageBytes ?? assets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
  const quota = usage?.usage.storageQuotaBytes ?? 100_000 * 1024 * 1024;
  const storagePercent = Math.min(100, usage?.usage.storagePercent ?? Math.round(usedStorage / quota * 100));
  const projectLimit = usage?.usage.projectLimit ?? 10_000;
  const currentMode = section === "thinking" ? "thinking" : section === "research" ? "research" : "chat";
  const sourceChatLabel = currentMode === "thinking" ? "Thinking AI" : currentMode === "research" ? "Research AI" : "Pixel_ai Chat";
  const storageTypes = ["text", "image", "video", "audio", "chat", "research"].map((kind) => ({ kind, bytes: assets.filter((asset) => asset.kind === kind).reduce((sum, asset) => sum + asset.sizeBytes, 0), count: assets.filter((asset) => asset.kind === kind).length }));

  const renderSidebar = () => <aside className={`app-sidebar ${mobileOpen ? "open" : ""}`}>
    <div className="sidebar-brand"><Link href="/dashboard" className="brand-lockup"><span className="brand-mark"><i /><i /><i /><i /></span><span>Pixel<span className="brand-ai">_ai</span></span></Link><button className="sidebar-menu" onClick={signOut} title="Log out" aria-label="Log out">↗</button></div>
    <nav aria-label="Workspace navigation">{navGroups.map((group) => <div key={group.title}><div className="workspace-label">{group.title}</div><div className="sidebar-nav">{group.items.map((item) => <Link href={item.path} key={item.path} className={section === item.key ? "active" : ""} onClick={() => setMobileOpen(false)}><span className="nav-icon" aria-hidden="true">{item.icon}</span><span className="nav-label">{item.label}</span></Link>)}</div></div>)}</nav>
    <div className="sidebar-spacer" />
    <div className="sidebar-plan-card"><div className="sidebar-plan-top"><span>Cloud storage</span><span className="plan-tag">Free studio</span></div><p>{bytesLabel(usedStorage)} of {bytesLabel(quota)} used</p><div className="storage-mini-track"><i style={{ width: `${storagePercent}%` }} /></div><div className="sidebar-plan-bottom"><span>{storagePercent}% used</span><Link href="/storage">Manage →</Link></div></div>
    <div className="sidebar-footer"><span className="avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span><div className="sidebar-user"><strong>{user.name}</strong><span>{user.email}</span></div><button className="sidebar-menu" aria-label="Log out" onClick={signOut}>···</button></div>
  </aside>;

  const renderAssetCard = (asset: Asset) => <article className="asset-card" key={asset.id}>
    <div className="asset-card-preview">{asset.kind === "image" && asset.hasFile ? <img src={imageUrl(asset)} alt={asset.prompt || asset.name} loading="lazy" /> : asset.kind === "audio" && asset.hasFile ? <audio src={imageUrl(asset)} controls preload="none" aria-label={`Preview ${asset.name}`} /> : asset.kind === "video" && asset.hasFile ? <video src={imageUrl(asset)} controls preload="none" aria-label={`Preview ${asset.name}`} /> : asset.content ? <span className="text-preview">{asset.content.slice(0, 280)}</span> : <span>{iconForKind[asset.kind] || "▧"}</span>}</div>
    <div className="asset-card-body"><div className="asset-card-title"><strong title={asset.name}>{asset.name}</strong><button aria-label={asset.favorite ? "Remove favorite" : "Favorite asset"} onClick={() => changeAsset(asset, "favorite")}>{asset.favorite ? "★" : "☆"}</button></div><div className="asset-card-meta"><span>{asset.kind} · {stringDate(asset.createdAt)}</span><span>{bytesLabel(asset.sizeBytes)}</span></div>{asset.folder && <div className="asset-card-meta"><span>▧ {asset.folder}</span></div>}{asset.tags?.length > 0 && <div className="asset-card-meta"><span>#{asset.tags.join(" · #")}</span></div>}<div className="asset-card-actions">{trashMode ? <><button onClick={() => changeAsset(asset, "restore")}>Restore</button><button className="danger-action" onClick={() => changeAsset(asset, "permanent")}>Delete forever</button></> : <><a href={`/api/assets/${asset.id}/file?download=true`}>Download ↓</a><button onClick={() => changeAsset(asset, "rename")}>Rename</button><button onClick={() => changeAsset(asset, "move")}>Move</button><button onClick={() => changeAsset(asset, "duplicate")}>Duplicate</button><button onClick={() => changeAsset(asset, "folder")}>Folder</button><button onClick={() => changeAsset(asset, "tags")}>Tags</button><button onClick={() => changeAsset(asset, "trash")}>Trash</button></>}</div></div>
  </article>;

  const renderDashboard = () => <>
    {!user.verified && <div className="notice-banner warning" style={{ marginBottom: 14 }}>✉ Your email is not yet verified. Add <strong>RESEND_API_KEY</strong> and <strong>EMAIL_FROM</strong> on the server to send verification links.</div>}
    <section className="welcome-banner"><div className="welcome-copy"><span>WELCOME BACK · CREATIVE STUDIO</span><h2>Good ideas, <em>{user.name.split(" ")[0]}.</em></h2><p>Your studio is 100% free. Humanize writing, generate Flux imagery, produce Kokoro voiceovers, and chat with Pixel_ai — with generous fair-use limits so it stays free for everyone.</p></div><Link href="/humanizer" className="button button-dark">Open Humanizer <span>↗</span></Link></section>
    <div className="metric-grid"><div className="metric-card"><div className="metric-top"><span>Storage used</span><span className="metric-icon">☁</span></div><strong className="metric-value">{bytesLabel(usedStorage)}</strong><span className="metric-bottom">of {bytesLabel(quota)} · {storagePercent}% used</span></div><div className="metric-card"><div className="metric-top"><span>Creations</span><span className="metric-icon">✳</span></div><strong className="metric-value">{usage?.usage.generationsThisMonth ?? 0}</strong><span className="metric-bottom">this month · free</span></div><div className="metric-card"><div className="metric-top"><span>Projects</span><span className="metric-icon">▧</span></div><strong className="metric-value">{usage?.usage.projects ?? projects.length}</strong><span className="metric-bottom">active creative workspaces</span></div><div className="metric-card"><div className="metric-top"><span>Conversations</span><span className="metric-icon">↗</span></div><strong className="metric-value">{usage?.usage.conversations ?? threads.length}</strong><span className="metric-bottom">saved with Pixel_ai</span></div></div>
    <div className="card" style={{ marginBottom: 15 }}><div className="card-title-row"><h2>Quick studio actions</h2><span>DEDICATED STUDIOS</span></div><div className="quick-actions"><Link href="/humanizer" className="quick-action"><span className="quick-icon">✳</span><span><strong>AI Humanizer Studio</strong><small>Rewriter, Q&amp;A &amp; Prompts</small></span></Link><Link href="/image-studio" className="quick-action"><span className="quick-icon">◉</span><span><strong>Imagine with Flux</strong><small>Image Studio · 1K/2K</small></span></Link><Link href="/voiceover" className="quick-action"><span className="quick-icon">♫</span><span><strong>Kokoro Voiceover</strong><small>Neural speech · local</small></span></Link><Link href="/chat" className="quick-action"><span className="quick-icon">↗</span><span><strong>Pixel_ai Chat</strong><small>Creative AI partner</small></span></Link></div></div>
    <div className="grid-2"><section className="card"><div className="card-title-row"><h2>Recent pieces</h2><Link href="/assets" className="section-link">See everything →</Link></div>{assets.length ? <div className="recent-list">{assets.slice(0, 5).map((asset) => <div className="recent-row" key={asset.id}><div className="asset-thumb">{asset.kind === "image" && asset.hasFile ? <img src={imageUrl(asset)} alt="" /> : iconForKind[asset.kind] || "▧"}</div><div className="recent-meta"><strong>{asset.name}</strong><span>{asset.kind} · {stringDate(asset.createdAt)}</span></div><span className="recent-size">{bytesLabel(asset.sizeBytes)}</span></div>)}</div> : <EmptyState icon="▦" title="Your studio is ready" text="Humanize text, create a voiceover, or start a chat with Pixel_ai." action={<Link className="button button-light" href="/humanizer">Open Humanizer</Link>} />}</section>
      <section className="card"><div className="card-title-row"><h2>Projects in progress</h2><Link href="/projects" className="section-link">All projects →</Link></div>{projects.length ? <div className="recent-list">{projects.slice(0, 4).map((project) => <div className="recent-row" key={project.id}><div className="asset-thumb">▧</div><div className="recent-meta"><strong>{project.name}</strong><span>{project.assetCount} files · {project.chatCount} conversations</span></div><Link href={`/assets?projectId=${project.id}`} className="section-link" aria-label={`Open ${project.name}`}>↗</Link></div>)}</div> : <EmptyState icon="▧" title="Organize your work" text="Group related drafts, chats, images and voiceovers in one project." action={<button className="button button-light" onClick={() => setProjectModal(true)}>Create a project +</button>} />}
      <div className="settings-section"><div className="card-title-row"><h2>Recent activity</h2><span>THIS MONTH</span></div>{usage?.activity?.length ? usage.activity.slice(0, 4).map((event) => <div className="recent-row" key={event.id}><div className="asset-thumb">{event.kind === "chat_message" ? "↗" : "✳"}</div><div className="recent-meta"><strong>{String(event.metadata?.mode || event.kind).replaceAll("_", " ")}</strong><span>{stringDate(event.createdAt)}</span></div></div>) : <div className="tool-note">Your creative creations will appear here.</div>}</div></section></div>
  </>;

  // --- DEDICATED HUMANIZER STUDIO CATEGORY ---
  const renderHumanizer = () => <>
    <div className="library-toolbar" style={{ marginBottom: 14 }}>
      <button type="button" className={`button ${humanizerTab === "rewrite" ? "button-dark" : "button-light"}`} onClick={() => setHumanizerTab("rewrite")}>✳ Text Humanizer</button>
      <button type="button" className={`button ${humanizerTab === "chat" ? "button-dark" : "button-light"}`} onClick={() => setHumanizerTab("chat")}>💬 Humanizer Chat &amp; Q&amp;A</button>
      <button type="button" className={`button ${humanizerTab === "prompt-humanizer" ? "button-dark" : "button-light"}`} onClick={() => setHumanizerTab("prompt-humanizer")}>⚡ Prompt Humanizer &amp; Templates</button>
    </div>

    {humanizerTab === "rewrite" && (
      <div className="studio-layout">
        <section className="tool-panel">
          <div className="card-title-row">
            <div><h2>AI Text Humanizer</h2><span>Rewrite text with natural human flow, vocabulary and cadence</span></div>
            <div className="tool-controls" style={{ marginTop: 0 }}>
              <label className="button button-light" style={{ cursor: "pointer" }}>Import .txt / .md<input type="file" accept=".txt,.md,.markdown,.json,.csv,.log,text/plain,text/markdown,application/json" style={{ display: "none" }} onChange={(event) => { importHumanizerFile(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
              <button className="section-link" onClick={() => { setHumanizerInput(""); setHumanizerOutput(""); }}>Clear</button>
            </div>
          </div>
          <textarea className="tool-textarea" value={humanizerInput} onChange={(event) => setHumanizerInput(event.target.value)} placeholder="Paste AI-generated or stiff text here to transform it into natural human writing…" aria-label="Text to humanize" />
          
          <div className="controls-grid">
            <label className="tool-field"><span>Tone</span><select value={tone} onChange={(event) => setTone(event.target.value)}><option>Warm and natural</option><option>Conversational &amp; friendly</option><option>Confident and direct</option><option>Professional &amp; polished</option><option>Playful &amp; witty</option><option>Empathetic &amp; caring</option><option>Thoughtful &amp; subtle</option></select></label>
            <label className="tool-field"><span>Writing style</span><select value={writingStyle} onChange={(event) => setWritingStyle(event.target.value)}><option>Personal narrative</option><option>Conversational</option><option>Editorial storytelling</option><option>Clear and direct</option><option>Engaging newsletter</option><option>Academic but accessible</option><option>Marketing copy</option></select></label>
            <label className="tool-field"><span>Readability</span><select value={readability} onChange={(event) => setReadability(event.target.value)}><option>Clear and accessible</option><option>Everyday plain English</option><option>Nuanced &amp; literary</option><option>Crisp and punchy</option></select></label>
            <label className="tool-field"><span>Length</span><select value={length} onChange={(event) => setLength(event.target.value)}><option>About the same length</option><option>A little shorter</option><option>More concise</option><option>Expand with human detail</option></select></label>
            <label className="tool-field"><span>Language</span><select value={language} onChange={(event) => setLanguage(event.target.value)}><option>English</option><option>Spanish</option><option>French</option><option>German</option><option>Portuguese</option><option>Italian</option><option>Japanese</option><option>Hindi</option><option>Preserve source language</option></select></label>
            <label className="tool-field"><span>Save to project</span><select value={toolProject} onChange={(event) => setToolProject(event.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          </div>

          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--ws-muted)" }}>
            <input type="checkbox" id="stripCliches" checked={stripCliches} onChange={(e) => setStripCliches(e.target.checked)} />
            <label htmlFor="stripCliches" style={{ cursor: "pointer" }}>Anti-AI filter: strip overused clichés (<em>'delve into'</em>, <em>'testament to'</em>, <em>'tapestry'</em>, <em>'furthermore'</em>)</label>
          </div>

          <div className="tool-controls" style={{ marginTop: 14 }}>
            <button className="button button-dark" onClick={humanize} disabled={humanizerBusy}>{humanizerBusy ? <><span className="spinner" /> Humanizing text…</> : <>Humanize text <span>✳</span></>}</button>
            <span className="provider-chip"><i /> Local Qwen · Private on your device</span>
            {humanizerBusy && <span className="queue-detail">Processing {chatProgress}%</span>}
          </div>

          {humanizerBusy && <div className="queue-progress"><i style={{ width: `${Math.max(3, chatProgress)}%` }} /></div>}

          {(humanizerOutput || humanizerBusy) && (
            <div className="result-panel">
              <div className="result-panel-head">
                <strong>Humanized Result</strong>
                <span>{humanizerOutput.split(/\s+/).filter(Boolean).length} words · Tone: {tone}</span>
              </div>
              <div className="result-text">{humanizerOutput || <span className="queue-status"><i /> Running on-device humanization…</span>}</div>
              {humanizerOutput && (
                <div className="tool-controls" style={{ marginTop: 12 }}>
                  <button className="button button-light" onClick={() => navigator.clipboard.writeText(humanizerOutput).then(() => notify("Copied to clipboard.", "success"))}>Copy</button>
                  <button className="button button-light" onClick={saveHumanized}>Save to library</button>
                  <a className="button button-light" href={`data:text/plain;charset=utf-8,${encodeURIComponent(humanizerOutput)}`} download="pixel-ai-humanized.txt">Download TXT ↓</a>
                  <a className="button button-light" href={`data:text/markdown;charset=utf-8,${encodeURIComponent(humanizerOutput)}`} download="pixel-ai-humanized.md">Download Markdown ↓</a>
                  <button className="button button-light" onClick={() => { setVoiceScript(humanizerOutput); window.location.assign("/voiceover"); }}>Send to Voiceover ♫</button>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="studio-side">
          <div className="studio-side-card">
            <h3>Humanizer Quick Prompts</h3>
            <p>One-click style modifiers to make writing instantly more human.</p>
            <div className="tool-side-list">
              <button className="tool-side-item" onClick={() => { setTone("Conversational & friendly"); setWritingStyle("Conversational"); setReadability("Everyday plain English"); notify("Set to Conversational & Friendly style.", "info"); }}>💬 Make it conversational <span>↗</span></button>
              <button className="tool-side-item" onClick={() => { setTone("Confident and direct"); setLength("More concise"); notify("Set to Confident & Direct style.", "info"); }}>⚡ Make it punchy &amp; concise <span>↗</span></button>
              <button className="tool-side-item" onClick={() => { setTone("Warm and natural"); setWritingStyle("Personal narrative"); notify("Set to Warm Personal Story style.", "info"); }}>📖 Warm personal narrative <span>↗</span></button>
              <button className="tool-side-item" onClick={() => { setTone("Empathetic & caring"); setWritingStyle("Direct customer message"); notify("Set to Empathetic Customer Voice.", "info"); }}>🤝 Empathetic human voice <span>↗</span></button>
            </div>
          </div>

          <div className="studio-side-card">
            <h3>Recent Humanized Drafts</h3>
            {humanizedAssets.length ? humanizedAssets.slice(0, 4).map((asset) => (
              <div key={asset.id} className="tool-side-item" style={{ cursor: "pointer" }} onClick={() => { if (asset.content) { setHumanizerOutput(asset.content); setHumanizerInput(asset.prompt || ""); notify(`Loaded ${asset.name}`, "info"); } }}>
                <span>✳</span> {asset.name.slice(0, 24)} <span>{stringDate(asset.createdAt)}</span>
              </div>
            )) : <p>Saved humanized drafts will appear here for fast access.</p>}
          </div>

          <div className="studio-side-card">
            <h3>Humanizer Guarantee</h3>
            <p>100% private in-browser model execution. No text sent to external AI servers for rewriting.</p>
          </div>
        </aside>
      </div>
    )}

    {humanizerTab === "chat" && (
      <div className="chat-layout">
        <aside className="chat-thread-panel">
          <div className="chat-thread-top">
            <div>
              <button className="button button-dark" onClick={() => createThread("humanizer")}>+ New Humanizer Chat</button>
              <input className="chat-thread-search" value={threadQuery} onChange={(event) => setThreadQuery(event.target.value)} placeholder="Search humanizer chats…" aria-label="Search humanizer chats" />
            </div>
          </div>
          <div className="thread-list">
            {filteredThreads.filter((t) => t.mode === "humanizer" || section === "humanizer").map((thread) => (
              <div key={thread.id} className={`thread-item ${thread.id === selectedThreadId ? "selected" : ""}`} onClick={() => setSelectedThreadId(thread.id)} role="button" tabIndex={0}>
                <strong>{thread.pinned ? "📌 " : ""}{thread.title}</strong>
                <small>{thread.messageCount} messages</small>
                <div className="thread-actions">
                  <button onClick={(e) => { e.stopPropagation(); updateThread(thread, { pinned: !thread.pinned }); }}>{thread.pinned ? "Unpin" : "Pin"}</button>
                  <button onClick={(e) => { e.stopPropagation(); deleteThread(thread); }}>Delete</button>
                </div>
              </div>
            ))}
            {!filteredThreads.length && <div className="tool-note">No humanizer chats yet. Start one to get advice on natural writing.</div>}
          </div>
        </aside>

        <section className="chat-message-panel">
          <div className="chat-topline">
            <div>
              <strong>Pixel_ai Humanizer Specialist</strong>
              <div className="chat-mode-chip" style={{ marginTop: 4 }}>Humanizing prompts, text, questions &amp; authentic voice coaching</div>
            </div>
            <div className="chat-topline-controls">
              <select aria-label="Choose model provider" value={chatProvider} onChange={(e) => setChatProvider(e.target.value)}>
                <option value="local-qwen">Local Qwen · private</option>
                <option value="openai">OpenAI{providers?.openai?.connected ? " · connected" : " · key needed"}</option>
                <option value="deepseek">DeepSeek{providers?.deepseek?.connected ? " · connected" : " · key needed"}</option>
                <option value="groq">Groq{providers?.groq?.connected ? " · connected" : " · key needed"}</option>
                <option value="openrouter">OpenRouter (free models){providers?.openrouter?.connected ? " · connected" : " · key needed"}</option>
              </select>
              <button className="topbar-icon" onClick={() => exportChat("md")} title="Download Markdown transcript">↓</button>
              <button className="topbar-icon" onClick={saveChatAsAsset} title="Save transcript to asset library">▣</button>
            </div>
          </div>

          <div className="chat-messages" ref={chatScroll}>
            {messages.length === 0 && !chatDraft && (
              <div className="chat-welcome">
                <div className="empty-icon">✳</div>
                <h3>Humanize Anything</h3>
                <p>Ask questions about making text sound human, get help humanizing prompts, rephrase cold emails, or eliminate AI clichés with Pixel_ai.</p>
                <div className="chat-suggestions">
                  <button onClick={() => setChatInput("How can I rewrite this cold email so it sounds like a real person talking to a colleague?")}>✉️ Humanize a cold email</button>
                  <button onClick={() => setChatInput("Scan this text for robotic AI clichés and give me natural conversational replacements: ")}>🔍 Scan text for AI clichés</button>
                  <button onClick={() => setChatInput("How do I write a prompt for an AI that forces it to sound 100% human and conversational?")}>⚡ Humanize an AI prompt</button>
                  <button onClick={() => setChatInput("Help me humanize my professional bio so it sounds warm, humble and authentic: ")}>✍️ Humanize my bio</button>
                </div>
              </div>
            )}
            {messages.map((message) => (
              <div className={`message-bubble ${message.role === "user" ? "user" : "assistant"}`} key={message.id}>
                <div className="message-avatar">{message.role === "user" ? user.name.slice(0, 1).toUpperCase() : "✳"}</div>
                <div className="message-card">
                  {message.attachments?.some((item) => item.startsWith("image:")) ? <div className="message-attachments"><span>📷 image attached</span></div> : null}
                  <MarkdownView source={message.content} />
                  <div className="message-actions">
                    <button onClick={() => modifyMessage(message, "copy")}>Copy</button>
                    {message.role === "user" && <button onClick={() => modifyMessage(message, "edit")}>Edit</button>}
                    <button onClick={() => modifyMessage(message, "delete")}>Delete</button>
                  </div>
                </div>
              </div>
            ))}
            {chatBusy && (
              <div className="message-bubble assistant">
                <div className="message-avatar">✳</div>
                <div className="message-card">
                  <p>{chatDraft || "Pixel_ai Humanizer is crafting a human response…"}</p>
                </div>
              </div>
            )}
          </div>

          <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); sendPrompt(chatInput, true, "humanizer"); }}>
            <div className="chat-compose-box">
              <textarea value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendPrompt(chatInput, true, "humanizer"); } }} placeholder="Ask a question about humanizing writing or paste text to polish…" aria-label="Humanizer question or text" />
              <div className="chat-compose-bottom">
                <span>Humanizer Specialist · Returns natural human voice advice</span>
                <button className="chat-send" type="submit" disabled={!chatInput.trim() || chatBusy} aria-label="Send message">{chatBusy ? "…" : "↑"}</button>
              </div>
            </div>
          </form>
        </section>
      </div>
    )}

    {humanizerTab === "prompt-humanizer" && (
      <div className="studio-layout">
        <section className="tool-panel">
          <div className="card-title-row">
            <div><h2>Prompt Humanizer</h2><span>Transform generic prompts into anti-AI human-voice instructions</span></div>
            <span className="provider-chip"><i /> Anti-AI Prompt Engine</span>
          </div>
          <p>Paste any basic prompt (e.g. <em>"Write an article about gardening"</em>) to convert it into a prompt that commands AI models to write with natural human cadence, active voice, and zero robotic filler.</p>
          <label className="tool-field">
            <span>Your original prompt</span>
            <textarea className="tool-textarea" style={{ minHeight: 110 }} value={rawPromptInput} onChange={(e) => setRawPromptInput(e.target.value)} placeholder="e.g. Write a newsletter about remote work tips, or write an introduction for my product…" />
          </label>
          <div className="tool-controls">
            <button className="button button-dark" onClick={humanizePrompt} disabled={promptHumanizerBusy || !rawPromptInput.trim()}>{promptHumanizerBusy ? <><span className="spinner" /> Humanizing prompt…</> : <>Humanize Prompt <span>⚡</span></>}</button>
          </div>

          {humanizedPromptOutput && (
            <div className="result-panel" style={{ marginTop: 14 }}>
              <div className="result-panel-head">
                <strong>Humanized Master Prompt</strong>
                <span>Optimized with anti-AI constraints</span>
              </div>
              <div className="result-text">{humanizedPromptOutput}</div>
              <div className="tool-controls" style={{ marginTop: 12 }}>
                <button className="button button-light" onClick={() => navigator.clipboard.writeText(humanizedPromptOutput).then(() => notify("Prompt copied to clipboard.", "success"))}>Copy Humanized Prompt</button>
                <button className="button button-dark" onClick={() => { setChatInput(humanizedPromptOutput); window.location.assign("/chat"); }}>Test in Pixel_ai Chat ↗</button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 24 }}>
            <h3 style={{ fontSize: 13, marginBottom: 10 }}>Anti-AI Prompt Templates Library</h3>
            <div style={{ display: "grid", gap: 10 }}>
              {promptHumanizerPresets.map((preset) => (
                <div key={preset.title} className="card" style={{ padding: 14, background: "var(--ws-bg)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 12 }}>{preset.title}</strong>
                    <button className="button button-light button-small" onClick={() => navigator.clipboard.writeText(preset.template).then(() => notify(`Copied "${preset.title}" prompt.`, "success"))}>Copy Template</button>
                  </div>
                  <p style={{ fontSize: 11, color: "var(--ws-muted)", margin: "6px 0 8px" }}>{preset.desc}</p>
                  <code style={{ display: "block", fontSize: 10, background: "var(--ws-soft)", padding: 8, borderRadius: 6, color: "var(--ws-ink)" }}>{preset.template}</code>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="studio-side">
          <div className="studio-side-card">
            <h3>Why Humanize Prompts?</h3>
            <p>Standard prompts produce robotic text packed with words like <em>'delve'</em>, <em>'moreover'</em>, and predictable paragraph lengths. Prompt humanization forces variable cadence and authentic perspective from the start.</p>
          </div>
          <div className="studio-side-card">
            <h3>Ready to Test?</h3>
            <p>Once you copy a humanized prompt, you can use it in Pixel_ai Chat or anywhere else you generate text.</p>
            <Link className="button button-light" href="/chat" style={{ marginTop: 10 }}>Open Pixel_ai Chat ↗</Link>
          </div>
        </aside>
      </div>
    )}
  </>;

  // --- IMAGE STUDIO ---
  const renderImageStudio = () => <div className="studio-layout"><section className="tool-panel"><div className="card-title-row"><div><h2>Imagine a scene</h2><span>{providers?.image?.connected ? providers.image.name : "Pollinations · free Flux (no key needed)"}</span></div><span className="provider-chip"><i /> Pollinations Flux</span></div><div className={"notice-banner " + (providers?.image?.connected ? "" : "warning")} style={{ marginBottom: 14 }}>Images are rendered by the free Pollinations Flux service. No API key is required; your prompt is sent to Pollinations to draw the image.</div><label className="tool-field"><span>Your prompt</span><textarea className="tool-textarea" style={{ minHeight: 128 }} value={imagePrompt} onChange={(event) => setImagePrompt(event.target.value)} placeholder="A sunlit glasshouse tucked into a hillside garden, delicate editorial illustration…" maxLength={6000} /></label><div className="controls-grid"><label className="tool-field"><span>Visual style</span><select value={imageStyle} onChange={(event) => setImageStyle(event.target.value)}><option>Editorial illustration</option><option>Photorealistic</option><option>Watercolor</option><option>Film photography</option><option>Minimalist poster</option><option>Dreamlike collage</option><option>3D render</option><option>Anime illustration</option></select></label><label className="tool-field"><span>Aspect ratio</span><select value={imageRatio} onChange={(event) => setImageRatio(event.target.value)}><option value="1:1">Square · 1:1</option><option value="16:9">Landscape · 16:9</option><option value="9:16">Portrait · 9:16</option><option value="4:3">Landscape · 4:3</option><option value="3:4">Portrait · 3:4</option><option value="3:2">Photo · 3:2</option><option value="2:3">Portrait photo · 2:3</option></select></label><label className="tool-field"><span>Resolution</span><select value={imageSize} onChange={(event) => setImageSize(event.target.value)}><option value="1K">1K · standard</option><option value="2K">2K · higher detail</option></select></label><label className="tool-field"><span>Variations</span><select value={imageVariations} onChange={(event) => setImageVariations(event.target.value)}><option value="1">1 image</option><option value="2">2 images</option><option value="3">3 images</option><option value="4">4 images</option></select></label><label className="tool-field"><span>Save to project</span><select value={toolProject} onChange={(event) => setToolProject(event.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label></div><div className="tool-controls"><button className="button button-dark" onClick={startImage} disabled={imageBusy || !providers?.image?.connected}>{imageBusy ? <><span className="spinner" /> Drawing your image…</> : <>Generate image <span>↗</span></>}</button><span className="queue-detail">{imageVariations} request{Number(imageVariations) === 1 ? "" : "s"} · {imageSize} · files count toward account storage</span></div>{imageJobState && <div className={"queue-card " + (imageJobState === "failed" ? "warning" : "")} style={{ marginTop: 13 }}><div className="queue-top"><strong>{imageJobState === "failed" ? "Image request failed" : imageJobState === "succeeded" ? "Image generation complete" : "Your prompt is with Flux"}</strong><span className="queue-status">{imageBusy ? <><i /> generating</> : imageJobState}</span></div><div className="queue-detail">{imageJobNote}</div>{imageJobState === "failed" && providers?.image?.connected && <button className="section-link" style={{ marginTop: 9 }} onClick={startImage}>Retry generation ↗</button>}</div>}{createdImages.length ? <div className="result-panel"><div className="result-panel-head"><strong>{createdImages.length === 1 ? "Your new frame" : <>{createdImages.length} new frames</>}</strong><span>Saved privately · {createdImages.map((asset) => bytesLabel(asset.sizeBytes)).join(" + ")}</span></div><div className="asset-grid">{createdImages.map((asset) => <article className="asset-card" key={asset.id}><div className="asset-card-preview"><img src={imageUrl(asset)} alt={asset.prompt || asset.name} /></div><div className="asset-card-body"><div className="asset-card-title"><strong title={asset.name}>{asset.name}</strong><button aria-label={asset.favorite ? "Remove favorite" : "Favorite image"} onClick={() => changeAsset(asset, "favorite")}>{asset.favorite ? "★" : "☆"}</button></div><div className="asset-card-actions"><a href={"/api/assets/" + asset.id + "/file?download=true"}>Download image ↓</a><Link href={"/assets?q=" + encodeURIComponent(asset.name)}>Open in library ↗</Link></div></div></article>)}</div></div> : <div className="result-placeholder" style={{ marginTop: 14 }}><div><div className="empty-icon">◉</div><strong>Your next picture starts with a prompt</strong><span>Generated images are saved in your private asset library.</span></div></div>}</section><aside className="studio-side"><div className="studio-side-card"><h3>Image model</h3><p>{providers?.image?.note || "Images are rendered by the free Pollinations Flux service."}</p>{providers?.image?.models?.slice(0, 4).map((model) => <div className="tool-side-item" key={model.id}><span>◉</span>{model.name}<span>{model.id === providers.image?.model ? "Selected" : "Flux"}</span></div>)}</div><div className="studio-side-card"><h3>Privacy &amp; provider limits</h3><p>Your prompt goes from Pixel_ai's server to the free Pollinations image service. No API key is involved, and nothing is sent to Google.</p></div><div className="studio-side-card"><h3>Recent images</h3>{imageAssets.length ? imageAssets.slice(0, 4).map((asset) => <Link className="tool-side-item" key={asset.id} href={"/assets?q=" + encodeURIComponent(asset.name)}><span>◉</span>{asset.name}<span>{stringDate(asset.createdAt)}</span></Link>) : <p>No saved images yet. Your first generated image will appear here.</p>}</div></aside></div>;

  // --- VIDEO STUDIO ---
  async function generateVideo() {
    if (videoMode === "text" && !videoPrompt.trim()) { notify("Describe the video first.", "error"); return; }
    if (videoMode === "image" && !videoImage) { notify("Choose an image to animate.", "error"); return; }
    setVideoBusy(true); setVideoResult(null);
    try {
      const result = await apiJson<{ asset: Asset }>("/api/video", { method: "POST", body: JSON.stringify({ mode: videoMode, prompt: videoPrompt, image: videoMode === "image" ? videoImage : undefined, projectId: toolProject || null }) });
      setVideoResult(result.asset);
      await Promise.all([loadAssets(), loadUsage()]);
      notify("Your video is ready and saved to the library.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Video generation failed.", "error"); }
    finally { setVideoBusy(false); }
  }

  function pickVideoImage(file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { notify("Use a PNG, JPEG or WebP image.", "error"); return; }
    const reader = new FileReader();
    reader.onload = () => setVideoImage(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  async function saveVideoBrief() {
    if (!videoPrompt.trim()) { notify("Write a video brief before saving it.", "error"); return; }
    try {
      const content = "# Video brief\n\n" + videoPrompt.trim() + "\n\nGeneration status: not generated. No video provider is configured.";
      await apiJson('/api/assets', { method: "POST", body: JSON.stringify({ name: "Video brief — " + new Date().toLocaleDateString() + ".md", kind: "text", content, mimeType: "text/markdown; charset=utf-8", projectId: toolProject || null, tags: ["video-brief", "not-generated"], metadata: { status: "not_generated", note: "Saved as a creative brief, not a generated video." } }) });
      await Promise.all([loadAssets(), loadUsage()]);
      notify("Video brief saved as text. No video was generated.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not save this video brief.", "error"); }
  }

  const renderVideoStudio = () => <div className="studio-layout"><section className="tool-panel"><div className="card-title-row"><h2>Make a video</h2><span>{providers?.video?.connected ? providers.video.name : "Hugging Face token needed"}</span></div>
    {!providers?.video?.connected && <div className="notice-banner warning" style={{ marginBottom: 14 }}>Video generation is not set up yet. Add HF_TOKEN and HF_VIDEO_SPACE to your environment (see SETUP-GUIDE.md). You can still save a brief below.</div>}
    <div className="controls-grid" style={{ marginBottom: 10 }}>
      <button type="button" className={`button ${videoMode === "text" ? "button-dark" : "button-light"}`} onClick={() => setVideoMode("text")}>Text → Video</button>
      <button type="button" className={`button ${videoMode === "image" ? "button-dark" : "button-light"}`} onClick={() => setVideoMode("image")}>Image → Video</button>
    </div>
    {videoMode === "image" && <label className="tool-field"><span>Image to animate</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { pickVideoImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />{videoImage && <img src={videoImage} alt="Selected" style={{ maxWidth: 220, borderRadius: 8, marginTop: 8 }} />}</label>}
    <label className="tool-field"><span>{videoMode === "image" ? "Motion prompt (optional)" : "Your video prompt"}</span><textarea className="tool-textarea" style={{ minHeight: 150 }} value={videoPrompt} onChange={(event) => setVideoPrompt(event.target.value)} maxLength={2000} placeholder="A steady cinematic shot of sunlight shifting across a quiet greenhouse, leaves moving softly in the breeze…" /></label>
    <label className="tool-field"><span>Save to project</span><select value={toolProject} onChange={(event) => setToolProject(event.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
    <div className="tool-controls"><button className="button button-dark" onClick={generateVideo} disabled={videoBusy || !providers?.video?.connected}>{videoBusy ? <><span className="spinner" /> Generating… this can take a few minutes</> : <>Generate video <span>▷</span></>}</button><button className="button button-light" onClick={saveVideoBrief} disabled={!videoPrompt.trim()}>Save brief ↓</button></div>
    {videoResult && <div style={{ marginTop: 14 }}><video src={imageUrl(videoResult)} controls style={{ width: "100%", borderRadius: 10 }} /></div>}
    <div className="tool-note" style={{ marginTop: 13 }}>Free Hugging Face GPU Spaces have a small daily quota and can be busy. If a run fails with a quota error, wait and retry.</div></section>
    <aside className="studio-side"><div className="studio-side-card"><h3>How it works</h3><p>Your prompt is sent from the server to a Hugging Face Space (for example Wan2.1). Your token never reaches the browser. The finished clip is saved privately in your library.</p></div></aside></div>;

  // --- VOICEOVER STUDIO ---
  const renderVoiceover = () => <div className="studio-layout"><section className="tool-panel"><div className="card-title-row"><h2>A script, with a voice</h2><span>Unlimited text · runs locally</span></div><div className="notice-banner" style={{ marginBottom: 13 }}>♫ Kokoro-82M runs on this device after its model download. Your script is not sent to Google or another voice API; finished audio is saved to your private library.</div><label className="tool-field"><span>Your voiceover script</span><textarea className="tool-textarea" style={{ minHeight: 230 }} value={voiceScript} onChange={(event) => setVoiceScript(event.target.value)} placeholder="Paste a script, a narration or a small story… Long scripts are automatically split into a queue of natural chunks." aria-label="Voiceover script" /></label><div className="controls-grid"><label className="tool-field"><span>Voice</span><select value={voiceName} onChange={(event) => setVoiceName(event.target.value)}><optgroup label="American English · feminine"><option value="af_heart">Heart · warm</option><option value="af_bella">Bella · expressive</option><option value="af_nicole">Nicole · thoughtful</option><option value="af_sarah">Sarah · bright</option><option value="af_sky">Sky · calm</option></optgroup><optgroup label="American English · masculine"><option value="am_adam">Adam · easygoing</option><option value="am_michael">Michael · clear</option></optgroup><optgroup label="British English"><option value="bf_emma">Emma · British</option><option value="bf_isabella">Isabella · British</option><option value="bm_george">George · British</option></optgroup><option value="ef_dora">Dora · Spanish / English mix</option></select></label><label className="tool-field"><span>Save to project</span><select value={toolProject} onChange={(event) => setToolProject(event.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label></div><div className="tool-controls"><button className="button button-dark" onClick={createVoiceover} disabled={voiceBusy}>{voiceBusy ? <><span className="spinner" /> Creating your voice…</> : <>Create voiceover <span>♫</span></>}</button><span className="provider-chip"><i /> Kokoro · on your device</span></div>{voiceBusy && <div className="queue-card" style={{ marginTop: 12 }}><div className="queue-top"><strong>Rendering a long script, a little at a time</strong><span>{voiceProgress}%</span></div><div className="queue-detail">{voiceProgressNote || "Loading Kokoro neural speech…"}</div><div className="queue-progress"><i style={{ width: `${Math.max(2, voiceProgress)}%` }} /></div></div>}{voiceUrl && <div className="result-panel"><div className="result-panel-head"><strong>Your private voiceover</strong><span>{voiceAsset ? bytesLabel(voiceAsset.sizeBytes) : "WAV · 24 kHz"}</span></div><audio controls src={voiceUrl} style={{ width: "100%" }} aria-label="Listen to the generated voiceover" /><div className="tool-controls"><a href={voiceUrl} download="pixel-ai-voiceover.wav" className="button button-light">Download WAV ↓</a>{voiceAsset && <Link className="button button-light" href={`/assets?q=${encodeURIComponent(voiceAsset.name)}`}>View in library</Link>}</div></div>}</section><aside className="studio-side"><div className="studio-side-card"><h3>No artificial script limits</h3><p>Your script is chunked on sentence boundaries and rendered locally on your device.</p></div><div className="studio-side-card"><h3>Model details</h3><div className="tool-side-list"><div className="tool-side-item">Kokoro-82M <span>open model</span></div><div className="tool-side-item">ONNX Runtime <span>local CPU</span></div><div className="tool-side-item">WAV · 24 kHz <span>downloadable</span></div></div></div><div className="studio-side-card"><h3>Your audio stays private</h3><p>Audio files are stored only in your private account library.</p></div></aside></div>;

  // --- PIXEL_AI CHAT & REASONING (WITH STRICT PIXEL_AI IDENTITY) ---
  const renderChat = () => <div className="chat-layout"><aside className="chat-thread-panel"><div className="chat-thread-top"><div><button className="button button-dark" onClick={() => createThread()}>+ New chat</button><input className="chat-thread-search" value={threadQuery} onChange={(event) => setThreadQuery(event.target.value)} placeholder="Find a conversation…" aria-label="Search conversations" /></div></div><div className="thread-list">{filteredThreads.filter((t) => t.mode !== "humanizer").map((thread) => <div key={thread.id} className={`thread-item ${thread.id === selectedThreadId ? "selected" : ""}`} onClick={() => setSelectedThreadId(thread.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") setSelectedThreadId(thread.id); }}><strong>{thread.pinned ? "📌 " : ""}{thread.title}</strong><small>{thread.folder ? `${thread.folder} · ` : ""}{thread.messageCount} message{thread.messageCount === 1 ? "" : "s"}</small><div className="thread-actions"><button onClick={(event) => { event.stopPropagation(); updateThread(thread, { pinned: !thread.pinned }); }}>{thread.pinned ? "Unpin" : "Pin"}</button><button onClick={(event) => { event.stopPropagation(); updateThread(thread, { favorite: !thread.favorite }); }}>{thread.favorite ? "★ Saved" : "☆ Favorite"}</button><button onClick={(event) => { event.stopPropagation(); const name = window.prompt("Rename conversation", thread.title); if (name?.trim()) updateThread(thread, { title: name.trim() }); }}>Rename</button><button onClick={(event) => { event.stopPropagation(); const folder = window.prompt("Folder or tag", thread.folder); if (folder !== null) updateThread(thread, { folder }); }}>Folder</button><button onClick={(event) => { event.stopPropagation(); deleteThread(thread); }}>Delete</button></div></div>)}{!filteredThreads.length && <div className="tool-note">No conversations yet. Start a new chat when you’re ready.</div>}</div><div className="tool-note" style={{ margin: 8 }}>Your chat history is private to your account and syncs when you sign in again.</div></aside>
    <section className="chat-message-panel"><div className="chat-topline"><div><strong>{selectedThread?.title || sourceChatLabel}</strong><div className="chat-mode-chip" style={{ marginTop: 4 }}>{currentMode === "thinking" ? "Thinking AI · Structured planning" : currentMode === "research" ? "Research AI · Cited public sources" : "Pixel_ai · Your creative studio assistant"}</div></div><div className="chat-topline-controls"><select aria-label="Choose model provider" value={chatProvider} onChange={(event) => { const value = event.target.value; setChatProvider(value); if (selectedThread) updateThread(selectedThread, { provider: value }); }}><option value="local-qwen">Local Qwen · private</option><option value="openai">OpenAI{providers?.openai?.connected ? " · connected" : " · key needed"}</option><option value="deepseek">DeepSeek{providers?.deepseek?.connected ? " · connected" : " · key needed"}</option><option value="groq">Groq{providers?.groq?.connected ? " · connected" : " · key needed"}</option>
                <option value="openrouter">OpenRouter (free models){providers?.openrouter?.connected ? " · connected" : " · key needed"}</option></select><button className="topbar-icon" onClick={() => exportChat("md")} title="Download Markdown transcript">↓</button><button className="topbar-icon" onClick={saveChatAsAsset} title="Save transcript to asset library">▣</button><button className="topbar-icon" onClick={() => exportChat("json")} title="Download JSON transcript">{`{}`}</button></div></div>
    <div className="chat-messages" ref={chatScroll} onScroll={(event) => { const element = event.currentTarget; autoScroll.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100; }}>{messages.length === 0 && !chatDraft && <div className="chat-welcome"><div className="empty-icon">{currentMode === "research" ? "⌕" : currentMode === "thinking" ? "◌" : "↗"}</div><h3>{currentMode === "research" ? "Curiosity is a good place to start." : currentMode === "thinking" ? "Let’s give that idea some shape." : "Chat with Pixel_ai"}</h3><p>{currentMode === "research" ? "Ask a question. If Wikipedia returns public matches, your answer includes linked citations. No source? No invented citation." : currentMode === "thinking" ? "Get a clear plan, visible assumptions, risks and a practical recommendation—without exposing hidden chain-of-thought." : "I am Pixel_ai, your AI creative studio assistant. Ask me anything, brainstorm ideas, write stories, or solve problems."}</p><div className="chat-suggestions"><button onClick={() => setChatInput("Who are you and what can you help me with in Pixel_ai?")}>🤖 Who are you?</button><button onClick={() => setChatInput(currentMode === "research" ? "What are the latest public approaches to reducing food waste?" : "Help me shape a thoughtful first draft for my next creative project.")}>{currentMode === "research" ? "Explore a topic" : "Shape a first draft"}</button><button onClick={() => setChatInput("Break this idea into a clear plan with risks and a small first step.")}>Make a simple plan</button></div></div>}{messages.map((message, index) => <div className={`message-bubble ${message.role === "user" ? "user" : "assistant"}`} key={message.id}><div className="message-avatar">{message.role === "user" ? user.name.slice(0, 1).toUpperCase() : "✳"}</div><div className="message-card">{message.attachments?.some((item) => item.startsWith("image:")) ? <div className="message-attachments"><span>📷 image attached</span></div> : null}<MarkdownView source={message.content} />{message.sources?.length ? <div className="message-sources"><strong>Sources · links retrieved from public search</strong>{message.sources.map((source, sourceIndex) => <a href={source.url} target="_blank" rel="noopener noreferrer" key={`${source.url}-${sourceIndex}`}>[{sourceIndex + 1}] {source.title} ↗</a>)}</div> : null}<div className="message-actions"><button onClick={() => modifyMessage(message, "copy")}>Copy</button>{message.role === "user" && <button onClick={() => modifyMessage(message, "edit")}>Edit</button>}<button onClick={() => modifyMessage(message, "delete")}>Delete</button>{message.role === "assistant" && index === messages.length - 1 && <button onClick={() => { const lastUser = [...messages].reverse().find((item) => item.role === "user"); if (lastUser) sendPrompt(lastUser.content, false); }}>Regenerate</button>}</div></div></div>)}{chatBusy && <div className="message-bubble assistant"><div className="message-avatar">✳</div><div className="message-card"><p>{chatDraft || `Pixel_ai is thinking…`}</p>{chatProvider === "local-qwen" && chatProgress > 0 && <div className="queue-progress"><i style={{ width: `${Math.max(3, chatProgress)}%` }} /></div>}</div></div>}</div>
    <form className="chat-compose" onSubmit={(event) => { event.preventDefault(); sendPrompt(chatInput, true); }}><div className="chat-compose-box">{chatImage && <div className="chat-attach-preview">{/* eslint-disable-line @next/next/no-img-element -- data: URLs cannot be optimized by next/image */}<img src={chatImage.dataUrl} alt="Attachment preview" /><span>{chatImage.name}</span><button type="button" onClick={() => setChatImage(null)} aria-label="Remove image attachment">×</button></div>}<textarea value={chatInput} onChange={(event) => setChatInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendPrompt(chatInput, true); } }} placeholder={chatProvider === "local-qwen" ? "Message Pixel_ai (private on-device model)…" : `Message Pixel_ai (${chatProvider})…`} aria-label="Your message" /><div className="chat-compose-bottom"><span>Pixel_ai Studio Assistant · Return to send · Shift + Return for new line</span><div className="chat-compose-actions"><button className="chat-attach" type="button" onClick={() => chatImageInput.current?.click()} disabled={chatBusy || (chatProvider !== "groq" && chatProvider !== "openai")} title={chatProvider === "groq" || chatProvider === "openai" ? "Attach an image (JPEG, PNG or WebP · up to 2MB)" : "Image attachments need Groq or OpenAI"} aria-label="Attach image">📷</button><button className="chat-send" type="submit" disabled={!chatInput.trim() || chatBusy} aria-label="Send message">{chatBusy ? "…" : "↑"}</button></div></div></div><input ref={chatImageInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPickImage} /></form></section></div>;

  // --- PROJECTS ---
  const renderProjects = () => <>
    <PageHeading title="A home for every idea" sub={`${projects.length} project${projects.length === 1 ? "" : "s"} · Keep related creations together in one place.`} action={<button className="button button-dark" onClick={() => setProjectModal(true)}>New project <span>+</span></button>} />
    {projects.length ? <div className="project-grid">{projects.map((project) => <article className="project-card" key={project.id} style={{ "--project-color": project.color === "amber" ? "#f8f1df" : project.color === "violet" ? "#efedfa" : project.color === "teal" ? "#e8f2ef" : "#f8edeb" } as React.CSSProperties}><div className="project-card-top"><span className="project-emoji">▧</span><button className="project-card-menu" title="Toggle favorite" onClick={() => updateProject(project.id, { favorite: !project.favorite })}>{project.favorite ? "★" : "☆"}</button></div><h3>{project.favorite ? "★ " : ""}{project.name}</h3><p>{project.description || "A little space for this idea to grow."}</p><div className="project-card-foot"><span>{project.assetCount} files · {project.chatCount} conversations</span><button onClick={() => { window.location.assign(`/assets?projectId=${project.id}`); }}>Open project →</button><a href={`/api/projects/${project.id}/export`} style={{ color: "var(--ws-muted)", fontSize: 7 }} title="Download this project and its data as JSON">Export ↓</a><button title="Rename project" onClick={() => { const name = window.prompt("Project name", project.name); if (name?.trim()) updateProject(project.id, { name }); }}>✎</button><button title="Delete project" onClick={() => removeProject(project)}>×</button></div></article>)}</div> : <EmptyState title="It all starts somewhere." text="Create your first project, then keep the drafts, chats and exports close together." action={<button className="button button-dark" onClick={() => setProjectModal(true)}>Create your first project +</button>} />}
    <div className="notice-banner" style={{ marginTop: 15 }}>Every project, file and conversation in your studio is 100% free and private to your account.</div>
  </>;

  // --- ASSET LIBRARY & CLOUD STORAGE ---
  const renderAssetLibrary = (storageView = false) => <>
    {storageView && <div className="storage-hero"><div><div className="eyebrow-pill plain">PRIVATE ACCOUNT STORAGE</div><strong>{bytesLabel(usedStorage)} <small style={{ fontSize: 9, fontWeight: 500, color: "var(--ws-muted)" }}>of {bytesLabel(quota)}</small></strong><p>{storagePercent}% used · includes files in trash until they are permanently removed.</p><div className="meter-track"><i style={{ width: `${storagePercent}%` }} /></div></div><div className="storage-hero-side"><div className="storage-ring" style={{ "--percent": storagePercent } as React.CSSProperties}><b>{storagePercent}%</b></div><small>{bytesLabel(Math.max(0, quota - usedStorage))} available</small></div></div>}
    <div className="library-toolbar"><input className="library-search" value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Search names, notes and prompts…" aria-label="Search assets" /><select value={assetFilter} onChange={(event) => setAssetFilter(event.target.value)} aria-label="Filter by asset type"><option value="all">Every type</option><option value="text">Text</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option><option value="chat">Chats</option><option value="research">Research</option></select><select value={libraryProject} onChange={(event) => setLibraryProject(event.target.value)} aria-label="Filter by project"><option value="">Every project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>{!trashMode && <label className="button button-light" style={{ cursor: "pointer" }}>Upload files<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,audio/wav,audio/mpeg,audio/mp4,audio/webm,audio/ogg,video/mp4,video/webm,.txt,.md,.markdown,.json,.csv,.log" style={{ display: "none" }} onChange={(event) => { uploadLibraryFiles(event.target.files); event.currentTarget.value = ""; }} /></label>}<button className={`button ${trashMode ? "button-violet" : "button-light"}`} onClick={() => setTrashMode(!trashMode)}>{trashMode ? "View library" : "Trash"}</button>{trashMode && <span className="queue-detail">Restore a file or permanently delete it to release storage.</span>}</div>
    {storageView && <div className="card" style={{ marginBottom: 13 }}><div className="card-title-row"><h2>Storage by type</h2><span>FILES AND TRASH INCLUDED</span></div>{storageTypes.map((item) => <div className="storage-type-row" key={item.kind}><span className="storage-type-icon">{iconForKind[item.kind]}</span><strong>{item.kind === "audio" ? "Voice & audio" : item.kind.charAt(0).toUpperCase() + item.kind.slice(1)}<small style={{ display: "block", color: "var(--ws-muted)", fontSize: 7, marginTop: 3 }}>{item.count} file{item.count === 1 ? "" : "s"}</small></strong><div className="meter-track"><i style={{ width: `${Math.min(100, usedStorage ? (item.bytes / usedStorage) * 100 : 0)}%` }} /></div><span>{bytesLabel(item.bytes)}</span></div>)}</div>}
    {assets.length ? <div className="asset-grid">{assets.map(renderAssetCard)}</div> : <EmptyState icon="▦" title={trashMode ? "Nothing in your trash" : "Your library is a blank little canvas"} text={trashMode ? "Files you remove will be kept here until you decide to delete them forever." : "Saved drafts, images, voiceovers, chat exports and research will all find a home here."} action={!trashMode ? <Link className="button button-light" href="/humanizer">Create something to save</Link> : null} />}
    {!trashMode && <p style={{ color: "var(--ws-muted)", fontSize: 8, marginTop: 15 }}>Private, account-owned files. Downloads are authorized through your session.</p>}
  </>;

  // --- SETTINGS ---
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- the JSON export is a file download; a plain anchor is required
  const renderSettings = () => <div className="grid-2"><section className="card"><div className="card-title-row"><h2>Your profile</h2><span>PRIVATE ACCOUNT</span></div><form onSubmit={saveSettings}><div className="settings-form"><label className="tool-field"><span>Display name</span><input value={settingsName} onChange={(event) => setSettingsName(event.target.value)} required maxLength={80} /></label><label className="tool-field"><span>Email address</span><input value={user.email} readOnly /><small className="queue-detail">Email changes require a verification flow.</small></label><label className="tool-field"><span>Current password</span><input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Only required to change your password" /></label><label className="tool-field"><span>New password</span><input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="10+ characters" minLength={10} /></label><label className="tool-field"><span>Appearance</span><select value={settingsTheme} onChange={(event) => setSettingsTheme(event.target.value)}><option value="light">Soft light</option><option value="dark">Deep dark</option></select></label></div><div className="tool-controls"><button className="button button-dark" disabled={settingsBusy}>{settingsBusy ? "Saving…" : "Save settings"}</button></div></form><div className="settings-section"><h3>Sessions</h3><p>These secure, revocable sessions are only visible to your own account.</p>{activeSessions.length ? activeSessions.map((session) => <div className="settings-row" key={session.id}><div><strong>{session.userAgent?.slice(0, 70) || "Current browser"}</strong><p>{stringDate(session.createdAt)}</p></div><span className="billing-status">Active</span></div>) : <p>Session information is not available.</p>}<button className="button button-light" style={{ marginTop: 8 }} onClick={signOutAll}>Sign out on all devices</button></div></section><section className="card"><div className="card-title-row"><h2>Your data belongs to you</h2><span>EXPORT · DELETE · MANAGE</span></div><div className="settings-section"><h3>Account export</h3><p>Download your profile, project list, full chat transcripts and saved assets (including stored media) as JSON.</p><a className="button button-light" href="/api/account/export">Download all account data ↓</a></div><div className="settings-section"><h3>Private media and storage</h3><p>File content is stored in this installation’s PostgreSQL database and is available only through authenticated owner-checked routes.</p><Link className="button button-light" href="/storage">Open cloud storage ↗</Link></div><div className="settings-section"><h3>Delete account</h3><p>This permanently removes your account, sessions, chats, projects and files. The password is required as a final confirmation.</p><form onSubmit={deleteAccount}><label className="tool-field"><span>Confirm your password</span><input type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} required /></label><button className="button button-danger" type="submit" disabled={settingsBusy}>Permanently delete my account</button></form></div></section></div>;

  const renderContent = () => {
    if (section === "humanizer") return renderHumanizer();
    if (section === "image-studio") return renderImageStudio();
    if (section === "video-studio") return renderVideoStudio();
    if (section === "voiceover") return renderVoiceover();
    if (["chat", "thinking", "research"].includes(section)) return renderChat();
    if (section === "projects") return renderProjects();
    if (section === "assets") return renderAssetLibrary(false);
    if (section === "storage") return renderAssetLibrary(true);
    if (section === "settings") return renderSettings();
    return renderDashboard();
  };

  if (loading) return <div className="workspace-app"><div className="app-sidebar" style={{ position: "fixed" }}><div className="sidebar-brand"><Link className="brand-lockup" href="/"><span className="brand-mark"><i /><i /><i /><i /></span>Pixel_ai</Link></div></div><main className="app-main" style={{ marginLeft: 246 }}><div className="topbar"><span>Opening your studio…</span></div><div className="workspace-loading"><div><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div></div></main></div>;

  return <div className={`workspace-app ${theme === "dark" ? "theme-dark" : ""}`}>
    <button className={`app-overlay ${mobileOpen ? "open" : ""}`} aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
    {renderSidebar()}
    <main className="app-main"><header className="topbar"><div className="topbar-left"><button className="mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>☰</button><div className="breadcrumb">My studio&nbsp; / &nbsp;<strong>{title.title}</strong></div></div><div className="topbar-right"><div className="global-search-wrap"><form className="search-box" onSubmit={(event) => { event.preventDefault(); setGlobalSearchOpen(false); const first = globalResults[0]; window.location.assign(first?.href || `/assets?q=${encodeURIComponent(globalQuery)}`); }}><span>⌕</span><input value={globalQuery} onFocus={() => setGlobalSearchOpen(true)} onBlur={() => window.setTimeout(() => setGlobalSearchOpen(false), 160)} onChange={(event) => { setGlobalQuery(event.target.value); setGlobalSearchOpen(true); }} placeholder="Search projects, chats, assets…" aria-label="Search your projects, chats and assets" /></form>{globalSearchOpen && globalQuery.trim().length >= 2 && <div className="global-search-results" role="listbox">{globalResults.length ? globalResults.map((result, index) => <Link key={`${result.type}-${index}`} href={result.href} role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => setGlobalSearchOpen(false)}><span className="search-result-icon">{result.icon}</span><span><strong>{result.title}</strong><small>{result.type} · {result.subtitle}</small></span><i>↗</i></Link>) : <p>No matching projects, chats or assets yet.</p>}</div>}</div><button className="topbar-icon" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title="Toggle theme" onClick={changeTheme}>{theme === "dark" ? "☼" : "◐"}</button><Link href="/storage" className="topbar-plan"><span className="plan-tag">100% Free</span><strong>{bytesLabel(usedStorage)}</strong></Link></div></header>
    <div className="workspace-content">{section !== "dashboard" && <PageHeading title={title.title} sub={title.sub} action={section === "projects" ? <button className="button button-dark" onClick={() => setProjectModal(true)}>New project <span>+</span></button> : section === "assets" ? <Link href="/storage" className="button button-light">Storage overview ↗</Link> : null} />}{renderContent()}</div></main>
    {toast && <div className="toast-stack" role="status"><div className={`toast-message ${toast.type}`}>{toast.message}</div></div>}
    {projectModal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProjectModal(false); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-project-title"><h2 id="new-project-title">Give your idea a little space</h2><p>Keep related drafts, images, chats and voiceovers close together.</p><form onSubmit={createProject}><label className="tool-field"><span>Project name</span><input autoFocus value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} placeholder="A name you’ll remember" maxLength={100} required /></label><label className="tool-field"><span>A sentence about it (optional)</span><textarea rows={3} value={newProjectDescription} onChange={(event) => setNewProjectDescription(event.target.value)} placeholder="What are you making?" maxLength={500} /></label><div className="modal-actions"><button type="button" className="button button-light" onClick={() => setProjectModal(false)}>Not now</button><button type="submit" className="button button-dark" disabled={projectBusy}>{projectBusy ? "Creating…" : "Create project ↗"}</button></div></form></section></div>}
  </div>;
}
