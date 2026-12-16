"use client";

import { useWorkspace } from "./context";
import { imageUrl } from "./shared";

export function VideoStudioSection() {
  const { generateVideo, pickVideoImage, projects, providers, quota, saveVideoBrief, section, setToolProject, setVideoMode, setVideoPrompt, toolProject, videoBusy, videoImage, videoMode, videoPrompt, videoResult } = useWorkspace();
  return <div className="studio-layout"><section className="tool-panel"><div className="card-title-row"><h2>Make a video</h2><span>{providers?.video?.connected ? providers.video.name : "Hugging Face token needed"}</span></div>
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
}
