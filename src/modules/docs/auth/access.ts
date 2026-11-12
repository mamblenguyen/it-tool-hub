import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { assertCan, capRole, type Permission, type Role } from "@/modules/docs/auth/permissions";
import { getCurrentUser, requireUser, type CurrentUser } from "@/modules/docs/auth/session";

/**
 * Effective role of a user inside one project (space).
 * Global administrators have every right everywhere; everybody else needs a
 * membership, and the membership role is capped by the account's global role.
 */
export async function getSpaceRole(user: CurrentUser | null, spaceId: string): Promise<Role | null> {
  if (!user) return null;
  if (user.role === "ADMIN") return "ADMIN";
  const m = await db.spaceMember.findUnique({ where: { spaceId_userId: { spaceId, userId: user.id } } });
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

/** Spaces the user belongs to (or all of them for a global administrator). */
export async function memberSpaceIds(user: CurrentUser | null): Promise<string[] | "all"> {
  if (!user) return [];
  if (user.role === "ADMIN") return "all";
  const rows = await db.spaceMember.findMany({ where: { userId: user.id }, select: { spaceId: true } });
  return rows.map((r) => r.spaceId);
}

/** Spaces a viewer may open: every public space plus the ones they belong to. */
export async function listVisibleSpaces(user: CurrentUser | null) {
  const ids = await memberSpaceIds(user);
  return db.space.findMany({
    where: ids === "all" ? {} : { OR: [{ isPublic: true }, { id: { in: ids } }] },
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
