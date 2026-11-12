import "server-only";
import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { can, type Permission, type Role } from "@/modules/docs/auth/permissions";
import { getSpaceRole, memberSpaceIds } from "@/modules/docs/auth/access";
import { getCurrentUser, type CurrentUser } from "@/modules/docs/auth/session";
import { getCurrentUser as getHubUser } from "@/core/auth/session";

/**
 * Page-level guard for admin routes. This is defence in depth only: every
 * Server Action / Route Handler re-checks authentication and permission itself.
 * `permission` is a *global* (account-level) permission, e.g. user management.
 */
export async function requireStaff(permission: Permission = "content:read"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect((await getHubUser()) ? "/?denied=docs" : "/login?next=/docs/manage");
  if (!can(user.role, permission)) redirect("/docs/manage?denied=1");
  return user;
}

/** Projects the user works in (all of them for a global administrator). */
export async function myProjects(user: CurrentUser) {
  const ids = await memberSpaceIds(user);
  return db.space.findMany({
    where: ids === "all" ? {} : { id: { in: ids } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
}

/** Resolves the project selected via ?space=slug among the user's projects. */
export async function pickSpace(user: CurrentUser, slug?: string) {
  const spaces = await myProjects(user);
  const current = spaces.find((s) => s.slug === slug) ?? spaces[0] ?? null;
  const role: Role | null = current ? await getSpaceRole(user, current.id) : null;
  return { spaces, current, role };
}

/** Page guard for one project: redirects to the dashboard when the user may not use `permission` there. */
export async function requireProjectRole(user: CurrentUser, spaceId: string, permission: Permission = "content:read"): Promise<Role> {
  const role = await getSpaceRole(user, spaceId);
  if (!can(role, permission)) redirect("/docs/manage?denied=1");
  return role!;
}
