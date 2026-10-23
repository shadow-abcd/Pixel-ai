import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { enforceRateLimit, getAuthedUser, jsonError, type PublicUser } from "@/lib/auth";

export async function getApiUser() {
  const user = await getAuthedUser();
  if (!user) return { user: null, response: jsonError("Sign in to continue.", 401) };
  if (!(await enforceRateLimit(user.id))) return { user: null, response: jsonError("You're making requests too quickly. Please wait a moment and retry.", 429) };
  return { user, response: null };
}

export async function ownsProject(projectId: string | null | undefined, userId: string) {
  if (!projectId) return true;
  const result = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, userId))).limit(1);
  return result.length > 0;
}

export function apiFailure(user: PublicUser | null, response: Response | null) {
  return response ?? (user ? null : jsonError("Sign in to continue.", 401));
}

export async function parseJson<T>(request: Request): Promise<T | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as T : null;
  } catch {
    return null;
  }
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
