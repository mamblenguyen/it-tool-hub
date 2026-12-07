import "server-only";
import { cache } from "react";
import { AppError } from "@/core/errors";
import { getCurrentUser as getHubUser } from "@/core/auth/session";
import { assertCan, type Permission, type Role } from "./permissions";

export { assertSameOrigin, clientIp } from "@/core/auth/session";

/**
 * The Docs tool's view of the signed-in account: `role` is the user's role IN THIS TOOL
 * (ToolAccess tool="docs"; Super Admin = ADMIN). Accounts without Docs access are treated like
 * anonymous visitors here: they can still read public spaces, nothing more.
 */
export type CurrentUser = { id: string; email: string; name: string; role: Role; workspaceId: string };

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const user = await getHubUser();
  const role = user?.tools.docs as Role | undefined;
  if (!user || !role) return null;
  return { id: user.id, email: user.email, name: user.name, role, workspaceId: user.workspaceId };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;
  if (await getHubUser()) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được cấp quyền dùng tool Tài liệu API");
  throw new AppError("UNAUTHENTICATED", "Vui lòng đăng nhập");
}

/** Authenticate + authorise. Call this at the top of every mutation. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  assertCan(user.role, permission);
  return user;
}
