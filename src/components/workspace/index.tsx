"use client";

import Link from "next/link";
import { bytesLabel } from "@/lib/format";
import type { User } from "./shared";
import { PageHeading } from "./shared";
import { WorkspaceContext } from "./context";
import { useWorkspaceState } from "./use-workspace-state";
import { SidebarSection } from "./sidebar";
import { DashboardSection } from "./dashboard";
import { HumanizerSection } from "./humanizer";
import { ImageStudioSection } from "./image-studio";
import { VideoStudioSection } from "./video-studio";
import { VoiceoverSection } from "./voiceover";
import { ChatSection } from "./chat";
import { ProjectsSection } from "./projects";
import { AssetLibrarySection } from "./asset-library";
import { SettingsSection } from "./settings";

export function Workspace({ section, initialUser }: { section: string; initialUser: User }) {
  const ws = useWorkspaceState(section, initialUser);
  const { loading, theme, mobileOpen, setMobileOpen, title, globalSearchOpen, globalResults, globalQuery, setGlobalSearchOpen, setGlobalQuery, changeTheme, usedStorage, toast, projectModal, setProjectModal, createProject, newProjectName, setNewProjectName, newProjectDescription, setNewProjectDescription, projectBusy } = ws;

  if (loading) return <div className="workspace-app"><div className="app-sidebar" style={{ position: "fixed" }}><div className="sidebar-brand"><Link className="brand-lockup" href="/"><span className="brand-mark"><i /><i /><i /><i /></span>Pixel_ai</Link></div></div><main className="app-main" style={{ marginLeft: 246 }}><div className="topbar"><span>Opening your studio…</span></div><div className="workspace-loading"><div><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div></div></main></div>;

  return (
    <WorkspaceContext.Provider value={ws}>
    <div className={`workspace-app ${theme === "dark" ? "theme-dark" : ""}`}>
    <button className={`app-overlay ${mobileOpen ? "open" : ""}`} aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
    <SidebarSection />
    <main className="app-main"><header className="topbar"><div className="topbar-left"><button className="mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>☰</button><div className="breadcrumb">My studio&nbsp; / &nbsp;<strong>{title.title}</strong></div></div><div className="topbar-right"><div className="global-search-wrap"><form className="search-box" onSubmit={(event) => { event.preventDefault(); setGlobalSearchOpen(false); const first = globalResults[0]; window.location.assign(first?.href || `/assets?q=${encodeURIComponent(globalQuery)}`); }}><span>⌕</span><input value={globalQuery} onFocus={() => setGlobalSearchOpen(true)} onBlur={() => window.setTimeout(() => setGlobalSearchOpen(false), 160)} onChange={(event) => { setGlobalQuery(event.target.value); setGlobalSearchOpen(true); }} placeholder="Search projects, chats, assets…" aria-label="Search your projects, chats and assets" /></form>{globalSearchOpen && globalQuery.trim().length >= 2 && <div className="global-search-results" role="listbox">{globalResults.length ? globalResults.map((result, index) => <Link key={`${result.type}-${index}`} href={result.href} role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => setGlobalSearchOpen(false)}><span className="search-result-icon">{result.icon}</span><span><strong>{result.title}</strong><small>{result.type} · {result.subtitle}</small></span><i>↗</i></Link>) : <p>No matching projects, chats or assets yet.</p>}</div>}</div><button className="topbar-icon" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title="Toggle theme" onClick={changeTheme}>{theme === "dark" ? "☼" : "◐"}</button><Link href="/storage" className="topbar-plan"><span className="plan-tag">100% Free</span><strong>{bytesLabel(usedStorage)}</strong></Link></div></header>
    <div className="workspace-content">{section !== "dashboard" && <PageHeading title={title.title} sub={title.sub} action={section === "projects" ? <button className="button button-dark" onClick={() => setProjectModal(true)}>New project <span>+</span></button> : section === "assets" ? <Link href="/storage" className="button button-light">Storage overview ↗</Link> : null} />}{section === "humanizer" ? <HumanizerSection /> : section === "image-studio" ? <ImageStudioSection /> : section === "video-studio" ? <VideoStudioSection /> : section === "voiceover" ? <VoiceoverSection /> : ["chat", "thinking", "research"].includes(section) ? <ChatSection /> : section === "projects" ? <ProjectsSection /> : section === "assets" ? <AssetLibrarySection storageView={false} /> : section === "storage" ? <AssetLibrarySection storageView={true} /> : section === "settings" ? <SettingsSection /> : <DashboardSection />}</div></main>
    {toast && <div className="toast-stack" role="status"><div className={`toast-message ${toast.type}`}>{toast.message}</div></div>}
    {projectModal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProjectModal(false); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-project-title"><h2 id="new-project-title">Give your idea a little space</h2><p>Keep related drafts, images, chats and voiceovers close together.</p><form onSubmit={createProject}><label className="tool-field"><span>Project name</span><input autoFocus value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} placeholder="A name you’ll remember" maxLength={100} required /></label><label className="tool-field"><span>A sentence about it (optional)</span><textarea rows={3} value={newProjectDescription} onChange={(event) => setNewProjectDescription(event.target.value)} placeholder="What are you making?" maxLength={500} /></label><div className="modal-actions"><button type="button" className="button button-light" onClick={() => setProjectModal(false)}>Not now</button><button type="submit" className="button button-dark" disabled={projectBusy}>{projectBusy ? "Creating…" : "Create project ↗"}</button></div></form></section></div>}
  </div>
    </WorkspaceContext.Provider>
  );
}
