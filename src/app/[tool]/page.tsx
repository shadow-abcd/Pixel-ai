import { notFound, redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { getAuthedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
const sections = new Set(["humanizer", "image-studio", "video-studio", "voiceover", "chat", "thinking", "research", "projects", "assets", "storage", "settings"]);
const titles: Record<string, string> = {
  humanizer: "Humanizer",
  "image-studio": "Image Studio",
  "video-studio": "Video Studio",
  voiceover: "Voiceover Studio",
  chat: "Chat",
  thinking: "Thinking AI",
  research: "Research",
  projects: "Projects",
  assets: "Asset library",
  storage: "Cloud storage",
  settings: "Settings",
};

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }) {
  const { tool } = await params;
  return { title: titles[tool] || "Workspace" };
}

export default async function ToolPage({ params }: { params: Promise<{ tool: string }> }) {
  const { tool } = await params;
  if (!sections.has(tool)) notFound();
  const user = await getAuthedUser();
  if (!user) redirect(`/login?next=%2F${encodeURIComponent(tool)}`);
  return <Workspace section={tool} initialUser={user} />;
}
