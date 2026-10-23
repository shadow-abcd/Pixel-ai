import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { generations, projects, type AssetKind } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
const kinds: AssetKind[] = ["text", "image", "video", "audio", "chat", "research", "other"];
type Body = { kind?: unknown; provider?: unknown; status?: unknown; prompt?: unknown; projectId?: unknown; metadata?: unknown };

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<Body>(request);
  if (!body || typeof body.kind !== "string" || !kinds.includes(body.kind as AssetKind)) return Response.json({ error: "Choose a supported generation type." }, { status: 400 });
  const projectId = typeof body.projectId === "string" && body.projectId ? body.projectId : null;
  if (projectId && (!isUuid(projectId) || !(await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, user.id))).limit(1)).length)) return Response.json({ error: "Project not found." }, { status: 404 });
  const status = ["queued", "processing", "example", "needs_provider"].includes(String(body.status)) ? String(body.status) : "queued";
  const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata as Record<string, unknown> : {};
  const [generation] = await db.insert(generations).values({ userId: user.id, projectId, kind: body.kind as AssetKind, provider: typeof body.provider === "string" ? body.provider.slice(0, 120) : "local browser model", status, prompt: typeof body.prompt === "string" ? body.prompt.slice(0, 10_000) : "", metadata }).returning();
  return Response.json({ generation }, { status: 201 });
}
