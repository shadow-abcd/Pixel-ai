import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { base64FromBlob, chunkSpeechText, generateLocalText, loadKokoro, synthesizeKokoro, wavBlob } from "@/components/local-ai";
import { apiJson, pageTitles } from "./shared";
import type { Asset, ChatMessage, Project, ProviderStatus, Thread, ToastInfo, Usage, User } from "./shared";

export function useWorkspaceState(section: string, initialUser: User) {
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
  const autoScrollRef = useRef(true);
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
    if (chatScroll.current && autoScrollRef.current) chatScroll.current.scrollTop = chatScroll.current.scrollHeight;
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

  return { activeSessions, assetFilter, assets, autoScrollRef, changeAsset, changeTheme, chatBusy, chatDraft, chatImage, chatImageInput, chatInput, chatProgress, chatProvider, chatScroll, createProject, createThread, createVoiceover, createdImages, currentMode, currentPassword, deleteAccount, deletePassword, deleteThread, exportChat, filteredThreads, generateVideo, globalQuery, globalResults, globalSearchOpen, humanize, humanizePrompt, humanizedAssets, humanizedPromptOutput, humanizerBusy, humanizerInput, humanizerOutput, humanizerTab, imageAssets, imageBusy, imageJobNote, imageJobState, imagePrompt, imageRatio, imageSize, imageStyle, imageVariations, importHumanizerFile, initialUser, language, length, libraryProject, libraryQuery, loadAssets, loadProjects, loadThreads, loadUsage, loading, messages, mobileOpen, modifyMessage, newPassword, newProjectDescription, newProjectName, notify, onPickImage, pickVideoImage, projectBusy, projectLimit, projectModal, projects, promptHumanizerBusy, providers, quota, rawPromptInput, readability, reloadOverview, removeProject, saveChatAsAsset, saveHumanized, saveSettings, saveVideoBrief, section, selectedThread, selectedThreadId, sendPrompt, setActiveSessions, setAssetFilter, setAssets, setChatBusy, setChatDraft, setChatImage, setChatInput, setChatProgress, setChatProvider, setCreatedImages, setCurrentPassword, setDeletePassword, setGlobalQuery, setGlobalResults, setGlobalSearchOpen, setHumanizedPromptOutput, setHumanizerBusy, setHumanizerInput, setHumanizerOutput, setHumanizerTab, setImageBusy, setImageJobNote, setImageJobState, setImagePrompt, setImageRatio, setImageSize, setImageStyle, setImageVariations, setLanguage, setLength, setLibraryProject, setLibraryQuery, setLoading, setMessages, setMobileOpen, setNewPassword, setNewProjectDescription, setNewProjectName, setProjectBusy, setProjectModal, setProjects, setPromptHumanizerBusy, setProviders, setRawPromptInput, setReadability, setSelectedThreadId, setSettingsBusy, setSettingsName, setSettingsTheme, setStripCliches, setTheme, setThreadQuery, setThreads, setToast, setTone, setToolProject, setTrashMode, setUsage, setUser, setVideoBusy, setVideoImage, setVideoMode, setVideoPrompt, setVideoResult, setVoiceAsset, setVoiceBusy, setVoiceName, setVoiceProgress, setVoiceProgressNote, setVoiceScript, setVoiceUrl, setWritingStyle, settingsBusy, settingsName, settingsTheme, signOut, signOutAll, sourceChatLabel, startImage, storagePercent, storageTypes, stripCliches, theme, threadQuery, threads, title, toast, tone, toolProject, trashMode, updateProject, updateThread, uploadLibraryFiles, usage, usedStorage, user, videoBusy, videoImage, videoMode, videoPrompt, videoResult, voiceAsset, voiceBusy, voiceName, voiceProgress, voiceProgressNote, voiceScript, voiceUrl, writingStyle };
}
