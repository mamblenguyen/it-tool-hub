import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { getCurrentUser as getHubUser } from "@/core/auth/session";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";
import { assertCan, capRole, type Permission, type Role } from "@/modules/docs/auth/permissions";
import { getCurrentUser, requireUser, type CurrentUser } from "@/modules/docs/auth/session";

/**
 * Effective role of a user inside one project (space).
 * Nobody has any role in a project of another workspace. Inside the workspace, Docs administrators have every
 * right; everybody else needs a membership, and the membership role is capped by the account's tool role.
 */
export async function getSpaceRole(user: CurrentUser | null, spaceId: string): Promise<Role | null> {
  if (!user) return null;
  const space = await db.space.findFirst({ where: { id: spaceId, workspaceId: user.workspaceId }, select: { members: { where: { userId: user.id }, select: { role: true } } } });
  if (!space) return null;
  if (user.role === "ADMIN") return "ADMIN";
  const m = space.members[0];
  return m ? capRole(m.role, user.role) : null;
}

/** Authenticate and authorise for one project. Call at the top of every project-scoped mutation. */
export async function requireSpacePermission(spaceId: string, permission: Permission): Promise<{ user: CurrentUser; role: Role }> {
  const user = await requireUser();
  const role = await getSpaceRole(user, spaceId);
  // Do not reveal whether a private project exists to people outside it.
  if (!role) throw new AppError("FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
  assertCan(role, permission);
  return { user, role };
}

/** Spaces the user belongs to (every space of their workspace for a Docs administrator). */
export async function memberSpaceIds(user: CurrentUser | null): Promise<string[]> {
  if (!user) return [];
  if (user.role === "ADMIN") {
    const all = await db.space.findMany({ where: { workspaceId: user.workspaceId }, select: { id: true } });
    return all.map((s) => s.id);
  }
  const rows = await db.spaceMember.findMany({ where: { userId: user.id, space: { workspaceId: user.workspaceId } }, select: { spaceId: true } });
  return rows.map((r) => r.spaceId);
}

/**
 * Spaces listed to a viewer: the public ones of their workspace (the internal workspace for anonymous visitors)
 * plus the ones they belong to. Public spaces of customers are reachable by their link only, never listed.
 */
export async function listVisibleSpaces(user: CurrentUser | null) {
  const ids = await memberSpaceIds(user);
  const workspaceId = (await getHubUser())?.workspaceId ?? INTERNAL_WORKSPACE_ID;
  return db.space.findMany({
    where: { OR: [{ isPublic: true, workspaceId }, { id: { in: ids } }] },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
}

export type ViewerSpace = {
  space: NonNullable<Awaited<ReturnType<typeof db.space.findUnique>>>;
  user: CurrentUser | null;
  /** Project role, or null for outsiders reading a public space. */
  role: Role | null;
  /** Members also see drafts and documents under review. */
  isMember: boolean;
};

/**
 * Loads a space for the public docs site, enforcing visibility:
 * unknown → 404, private + anonymous → login, private + outsider → 404.
 */
export const viewerSpace = cache(async (slug: string): Promise<ViewerSpace> => {
  const space = await db.space.findUnique({ where: { slug } });
  if (!space) notFound();
  const user = await getCurrentUser();
  const role = await getSpaceRole(user, space.id);
  if (!space.isPublic && !role) {
    if (!user) redirect(`/login?next=${encodeURIComponent(`/docs/${slug}`)}`);
    notFound();
  }
  return { space, user, role, isMember: !!role };
});

/** Same visibility rules for Route Handlers, returning null instead of redirecting. */
export async function canViewSpaceId(spaceId: string): Promise<boolean> {
  const space = await db.space.findUnique({ where: { id: spaceId }, select: { isPublic: true } });
  if (!space) return false;
  if (space.isPublic) return true;
  return !!(await getSpaceRole(await getCurrentUser(), spaceId));
}
