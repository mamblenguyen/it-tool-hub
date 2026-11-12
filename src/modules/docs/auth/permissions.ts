import { AppError } from "@/core/errors";

export type Role = "ADMIN" | "EDITOR" | "REVIEWER";

export type Permission =
  | "content:read"
  | "content:write"
  | "content:submit"
  | "content:review"
  | "content:publish"
  | "content:delete"
  | "api:write"
  | "api:import"
  | "api:delete"
  | "space:manage"
  | "audit:read"
  | "feedback:read";

const MATRIX: Record<Role, readonly Permission[]> = {
  ADMIN: [
    "content:read", "content:write", "content:submit", "content:review", "content:publish", "content:delete",
    "api:write", "api:import", "api:delete", "space:manage", "audit:read", "feedback:read",
  ],
  // Editors write and publish approved docs, but cannot approve their own work.
  EDITOR: ["content:read", "content:write", "content:submit", "content:publish", "api:write", "api:import", "feedback:read"],
  // Reviewers read everything in their projects and decide on review requests.
  REVIEWER: ["content:read", "content:review", "feedback:read"],
};

const RANK: Record<Role, number> = { REVIEWER: 1, EDITOR: 2, ADMIN: 3 };

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && MATRIX[role].includes(permission);
}

export function assertCan(role: Role | null | undefined, permission: Permission): void {
  if (!can(role, permission)) throw new AppError("FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
}

/** The weaker of two roles: a project role can never exceed the account's global role. */
export function capRole(a: Role, b: Role): Role {
  return RANK[a] <= RANK[b] ? a : b;
}
