"use client";

import { useWorkspace } from "./context";
import { EmptyState, PageHeading } from "./shared";

export function ProjectsSection() {
  const { assets, length, projects, removeProject, setProjectModal, title, updateProject } = useWorkspace();
  return <>
    <PageHeading title="A home for every idea" sub={`${projects.length} project${projects.length === 1 ? "" : "s"} · Keep related creations together in one place.`} action={<button className="button button-dark" onClick={() => setProjectModal(true)}>New project <span>+</span></button>} />
    {projects.length ? <div className="project-grid">{projects.map((project) => <article className="project-card" key={project.id} style={{ "--project-color": project.color === "amber" ? "#f8f1df" : project.color === "violet" ? "#efedfa" : project.color === "teal" ? "#e8f2ef" : "#f8edeb" } as React.CSSProperties}><div className="project-card-top"><span className="project-emoji">▧</span><button className="project-card-menu" title="Toggle favorite" onClick={() => updateProject(project.id, { favorite: !project.favorite })}>{project.favorite ? "★" : "☆"}</button></div><h3>{project.favorite ? "★ " : ""}{project.name}</h3><p>{project.description || "A little space for this idea to grow."}</p><div className="project-card-foot"><span>{project.assetCount} files · {project.chatCount} conversations</span><button onClick={() => { window.location.assign(`/assets?projectId=${project.id}`); }}>Open project →</button><a href={`/api/projects/${project.id}/export`} style={{ color: "var(--ws-muted)", fontSize: 7 }} title="Download this project and its data as JSON">Export ↓</a><button title="Rename project" onClick={() => { const name = window.prompt("Project name", project.name); if (name?.trim()) updateProject(project.id, { name }); }}>✎</button><button title="Delete project" onClick={() => removeProject(project)}>×</button></div></article>)}</div> : <EmptyState title="It all starts somewhere." text="Create your first project, then keep the drafts, chats and exports close together." action={<button className="button button-dark" onClick={() => setProjectModal(true)}>Create your first project +</button>} />}
    <div className="notice-banner" style={{ marginTop: 15 }}>Every project, file and conversation in your studio is 100% free and private to your account.</div>
  </>;
}
