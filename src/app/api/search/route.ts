import { and, desc, eq, ilike, isNull } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatThreads, projects } from "@/db/schema";
import { getApiUser } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 120) || "";
  if (query.length < 2) return Response.json({ results: [] });
  const pattern = `%${query}%`;
  const [userProjects, userAssets, userThreads] = await Promise.all([
    db.select({ id: projects.id, name: projects.name, description: projects.description, updatedAt: projects.updatedAt }).from(projects).where(and(eq(projects.userId, user.id), ilike(projects.name, pattern))).orderBy(desc(projects.updatedAt)).limit(5),
    db.select({ id: assets.id, name: assets.name, kind: assets.kind, prompt: assets.prompt, projectId: assets.projectId, updatedAt: assets.updatedAt }).from(assets).where(and(eq(assets.userId, user.id), isNull(assets.deletedAt), ilike(assets.name, pattern))).orderBy(desc(assets.updatedAt)).limit(8),
    db.select({ id: chatThreads.id, title: chatThreads.title, folder: chatThreads.folder, mode: chatThreads.mode, updatedAt: chatThreads.updatedAt }).from(chatThreads).where(and(eq(chatThreads.userId, user.id), ilike(chatThreads.title, pattern))).orderBy(desc(chatThreads.updatedAt)).limit(5),
  ]);
  const results = [
    ...userProjects.map((project) => ({ type: "Project", icon: "▧", title: project.name, subtitle: project.description || "Your project", href: `/assets?projectId=${project.id}` })),
    ...userAssets.map((asset) => ({ type: asset.kind, icon: asset.kind === "image" ? "◉" : asset.kind === "audio" ? "♫" : "✳", title: asset.name, subtitle: `${asset.kind} · ${asset.prompt?.slice(0, 65) || "Your saved asset"}`, href: `/assets?q=${encodeURIComponent(asset.name)}` })),
    ...userThreads.map((thread) => ({ type: "Chat", icon: "↗", title: thread.title, subtitle: `${thread.mode} · ${thread.folder || "Conversation"}`, href: `/${thread.mode === "thinking" || thread.mode === "research" ? thread.mode : "chat"}?thread=${thread.id}` })),
  ].slice(0, 18);
  return Response.json({ results });
}
