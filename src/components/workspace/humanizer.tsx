"use client";

import { useWorkspace } from "./context";
import { MarkdownView } from "@/components/markdown-view";
import Link from "next/link";
import { promptHumanizerPresets, stringDate } from "./shared";

export function HumanizerSection() {
  const { chatBusy, chatDraft, chatInput, chatProgress, chatProvider, chatScroll, createThread, deleteThread, exportChat, filteredThreads, humanize, humanizePrompt, humanizedAssets, humanizedPromptOutput, humanizerBusy, humanizerInput, humanizerOutput, humanizerTab, importHumanizerFile, language, length, messages, modifyMessage, notify, projects, promptHumanizerBusy, providers, rawPromptInput, readability, saveChatAsAsset, saveHumanized, section, selectedThreadId, sendPrompt, setChatInput, setChatProvider, setHumanizerInput, setHumanizerOutput, setHumanizerTab, setLanguage, setLength, setRawPromptInput, setReadability, setSelectedThreadId, setStripCliches, setThreadQuery, setTone, setToolProject, setVoiceScript, setWritingStyle, stripCliches, threadQuery, title, tone, toolProject, updateThread, user, writingStyle } = useWorkspace();
  return <>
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
}
