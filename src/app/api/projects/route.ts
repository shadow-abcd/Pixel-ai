import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { assets, chatThreads, projects } from "@/db/schema";
import { getApiUser, parseJson } from "@/lib/http";
import { workspaceProjectLimit } from "@/lib/storage";

export const dynamic = "force-dynamic";

type ProjectBody = { name?: unknown; description?: unknown; color?: unknown };

export async function GET(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100);
  const where = query
    ? and(eq(projects.userId, user.id), or(ilike(projects.name, `%${query}%`), ilike(projects.description, `%${query}%`)))
    : eq(projects.userId, user.id);
  const rows = await db.select().from(projects).where(where).orderBy(desc(projects.updatedAt));
  const withCounts = await Promise.all(rows.map(async (project) => {
    const [assetsCount, chatsCount] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(assets).where(and(eq(assets.userId, user.id), eq(assets.projectId, project.id))),
      db.select({ count: sql<number>`count(*)::int` }).from(chatThreads).where(and(eq(chatThreads.userId, user.id), eq(chatThreads.projectId, project.id))),
    ]);
    return { ...project, assetCount: assetsCount[0]?.count ?? 0, chatCount: chatsCount[0]?.count ?? 0 };
  }));
  const cap = workspaceProjectLimit();
  return Response.json({ projects: withCounts, projectLimit: cap, projectCount: rows.length });
}

export async function POST(request: Request) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const body = await parseJson<ProjectBody>(request);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 100) : "";
  if (!name) return Response.json({ error: "Give your project a name." }, { status: 400 });
  const maxProjects = workspaceProjectLimit();
  const color = typeof body?.color === "string" && /^[a-z-]{2,20}$/.test(body.color) ? body.color : "violet";
  try {
    const project = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id})::bigint + 1)`);
      const [existing] = await tx.select({ count: sql<number>`count(*)::int` }).from(projects).where(eq(projects.userId, user.id));
      if ((existing?.count ?? 0) >= maxProjects) throw new Error("project_limit");
      const [created] = await tx.insert(projects).values({
        userId: user.id,
        name,
        description: typeof body?.description === "string" ? body.description.trim().slice(0, 500) : "",
        color,
      }).returning();
      return created;
    });
    return Response.json({ project }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "project_limit") return Response.json({ error: `You have reached the ${maxProjects.toLocaleString()}-project workspace limit. Delete unused projects to create more.` }, { status: 403 });
    throw error;
  }
}
