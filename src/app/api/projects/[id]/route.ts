import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { getApiUser, isUuid, parseJson } from "@/lib/http";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
type UpdateBody = { name?: unknown; description?: unknown; color?: unknown; favorite?: unknown };

export async function PATCH(request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Project not found." }, { status: 404 });
  const body = await parseJson<UpdateBody>(request);
  if (!body) return Response.json({ error: "Invalid project changes." }, { status: 400 });
  const patch: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 100);
    if (!name) return Response.json({ error: "Project name cannot be empty." }, { status: 400 });
    patch.name = name;
  }
  if (typeof body.description === "string") patch.description = body.description.trim().slice(0, 500);
  if (typeof body.favorite === "boolean") patch.favorite = body.favorite;
  if (typeof body.color === "string" && /^[a-z-]{2,20}$/.test(body.color)) patch.color = body.color;
  const [project] = await db.update(projects).set(patch).where(and(eq(projects.id, id), eq(projects.userId, user.id))).returning();
  if (!project) return Response.json({ error: "Project not found." }, { status: 404 });
  return Response.json({ project });
}

export async function DELETE(_request: Request, context: Context) {
  const { user, response } = await getApiUser();
  if (response || !user) return response;
  const { id } = await context.params;
  if (!isUuid(id)) return Response.json({ error: "Project not found." }, { status: 404 });
  const [deleted] = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id))).returning({ id: projects.id });
  if (!deleted) return Response.json({ error: "Project not found." }, { status: 404 });
  return Response.json({ ok: true });
}
