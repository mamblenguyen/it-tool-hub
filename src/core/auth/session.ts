import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "../db";
import { AppError } from "../errors";
import { customerToolRole } from "../billing-model";
import { TOOLS, isValidToolRole, topRole, type ToolKey } from "../tools/registry";
import type { WorkspaceRole } from "../workspace";

export const SESSION_COOKIE = "hub_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

export type SystemRole = "SUPER_ADMIN" | "USER";

/** The logged-in account, with its role in every tool it may use. */
export type HubUser = {
  id: string;
  email: string;
  name: string;
  systemRole: SystemRole;
  mustChangePassword: boolean;
  /** tool key → role; tools missing here are not available to the user */
  tools: Partial<Record<ToolKey, string>>;
  /** Data of "Công việc" and "Tài liệu API" is only visible inside the same workspace */
  workspaceId: string;
  workspaceRole: WorkspaceRole;
  /** true: an account of a paying customer (its tools come from the plan) */
  isCustomer: boolean;
};

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt,
      ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: h.get("user-agent")?.slice(0, 255) ?? null,
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Id of the session in the current request (to keep it when signing out other devices). */
export async function currentSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { id: true } });
  return s?.id ?? null;
}

/**
 * Resolves the logged-in user from the session cookie (memoised per request).
 * Sessions live in the database, so locking an account or changing a role takes effect on the next request.
 */
export const getCurrentUser = cache(async (): Promise<HubUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { toolAccess: { select: { tool: true, role: true } }, workspace: { select: { kind: true, subscription: { select: { endsAt: true, plan: { select: { allTools: true } } } } } } } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active) return null;
  const u = session.user;
  const isCustomer = u.workspace.kind === "CUSTOMER";
  // A customer without a running subscription keeps the account and the data, and only the tools of the free plan.
  const expired = isCustomer && !(u.workspace.subscription && u.workspace.subscription.endsAt > new Date());
  const tools: HubUser["tools"] = {};
  if (u.systemRole === "SUPER_ADMIN" && !isCustomer) {
    for (const t of TOOLS) tools[t.key] = topRole(t.key);
  } else {
    const free = expired ? new Set((await db.plan.findFirst({ where: { isFree: true, active: true }, select: { tools: true } }))?.tools ?? []) : null;
    for (const a of u.toolAccess) if (isValidToolRole(a.tool, a.role) && (!free || free.has(a.tool))) tools[a.tool as ToolKey] = a.role;
    // gói "Trọn bộ" còn hạn: có luôn cả tool thêm sau này, không phải chờ ai đồng bộ lại quyền
    if (isCustomer && !expired && u.workspace.subscription?.plan.allTools) for (const t of TOOLS) tools[t.key] = customerToolRole(t.key, u.workspaceRole);
  }
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    systemRole: isCustomer ? "USER" : u.systemRole,
    mustChangePassword: u.mustChangePassword,
    tools,
    workspaceId: u.workspaceId,
    workspaceRole: u.workspaceRole,
    isCustomer,
  };
});

export async function requireUser(): Promise<HubUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Vui lòng đăng nhập");
  return user;
}

/** For Server Actions / Route Handlers that manage accounts. */
export async function requireSuperAdmin(): Promise<HubUser> {
  const user = await requireUser();
  if (user.systemRole !== "SUPER_ADMIN") throw new AppError("FORBIDDEN", "Chỉ Super Admin mới có quyền này");
  return user;
}

/** Role of the user inside a tool, or null when the tool is not available to them. */
export function toolRole(user: HubUser | null, tool: ToolKey): string | null {
  return user?.tools[tool] ?? null;
}

/**
 * Page guard: signs in when needed, sends users without access back to the Hub home page,
 * and forces a password change first when the account requires it.
 */
export async function requirePageUser(next: string): Promise<HubUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.mustChangePassword && !next.startsWith("/account")) redirect(`/account?force=1&next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireToolPage(tool: ToolKey, next: string): Promise<{ user: HubUser; role: string }> {
  const user = await requirePageUser(next);
  const role = toolRole(user, tool);
  // customers see what the tool does and how to get it; staff are told to ask an administrator
  if (!role) redirect(user.isCustomer ? `/upgrade/${tool}` : `/?denied=${tool}`);
  return { user, role };
}

export async function requireSuperAdminPage(next: string): Promise<HubUser> {
  const user = await requirePageUser(next);
  if (user.systemRole !== "SUPER_ADMIN") redirect("/?denied=admin");
  return user;
}

/**
 * CSRF defence for Route Handlers (Server Actions are protected by Next.js
 * Origin checks). Rejects state-changing requests from foreign origins.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origin).host !== host) throw new AppError("FORBIDDEN", "Cross-origin request bị từ chối");
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
