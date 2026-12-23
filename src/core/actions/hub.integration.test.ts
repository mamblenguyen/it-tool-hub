import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory cookie jar standing in for Next's request-scoped cookies().
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
  },
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import bcrypt from "bcryptjs";
import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { SESSION_COOKIE, getCurrentUser } from "@/core/auth/session";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { changePassword } from "@/core/actions/account";
import { createUser, resetPassword, setToolAccess, updateUser } from "@/core/actions/admin";

const tag = `hub${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const ids = {} as Record<"super" | "user" | "legacy", string>;
const email = (k: string) => `${tag}-${k}@test.local`;

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(k: "super" | "user") {
  jar.clear();
  await resetRateLimits();
  await expect(login(null, form({ email: email(k), password: PASSWORD }))).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/" });
}

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  ids.super = (await db.user.create({ data: { email: email("super"), name: "Super", passwordHash, systemRole: "SUPER_ADMIN" } })).id;
  ids.user = (await db.user.create({ data: { email: email("user"), name: "User", passwordHash, toolAccess: { create: { tool: "tasks", role: "MEMBER" } } } })).id;
  // OurTask accounts arrive with bcrypt hashes
  ids.legacy = (await db.user.create({ data: { email: email("legacy"), name: "Legacy", passwordHash: await bcrypt.hash(PASSWORD, 4) } })).id;
});
afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(async () => {
  jar.clear();
  await resetRateLimits();
});

describe("sign-in", () => {
  it("resolves tool roles: Super Admin gets the top role everywhere, others only what was granted", async () => {
    await loginAs("super");
    expect((await getCurrentUser())?.tools).toEqual({ docs: "ADMIN", tasks: "ADMIN", news: "ADMIN", voice: "USER", "project-analyzer": "USER", "dev-studio": "USER", "db-studio": "USER", "image-studio": "USER", "pdf-to-word": "USER", "doc-compare": "USER", "translate-studio": "USER", "ai-image-studio": "USER", calendar: "USER", "unblock-puzzle": "PLAYER", "rolling-block": "PLAYER", "speed-typing": "USER", "listen-fill": "EDITOR", "word-quest": "PLAYER", battleship: "PLAYER", chess: "PLAYER", xiangqi: "PLAYER", reminders: "USER", expense: "USER", "qr-pay": "USER", "split-bill": "USER", "color-picker": "USER", "qr-maker": "USER", "id-photo": "USER", "lucky-wheel": "USER", "scan-pdf": "USER", "do-dung": "USER", flashcards: "USER", "so-dia-chi": "USER", "ghi-chu": "USER", "di-cho": "USER", "thoi-quen": "USER" });
    await loginAs("user");
    expect((await getCurrentUser())?.tools).toEqual({ tasks: "MEMBER" });
  });

  it("accepts an imported bcrypt password once and upgrades it to scrypt", async () => {
    await expect(login(null, form({ email: email("legacy"), password: PASSWORD }))).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/" });
    const u = await db.user.findUniqueOrThrow({ where: { id: ids.legacy } });
    expect(u.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(u.lastLoginAt).not.toBeNull();
  });

  it("refuses locked accounts and sends accounts with a temporary password to the change form", async () => {
    await db.user.update({ where: { id: ids.legacy }, data: { active: false } });
    expect(await login(null, form({ email: email("legacy"), password: PASSWORD }))).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await db.user.update({ where: { id: ids.legacy }, data: { active: true, mustChangePassword: true } });
    await expect(login(null, form({ email: email("legacy"), password: PASSWORD, next: "/tasks" }))).rejects.toMatchObject({
      digest: `NEXT_REDIRECT;/account?force=1&next=${encodeURIComponent("/tasks")}`,
    });
  });

  it("changing the password clears the flag and signs out other devices", async () => {
    jar.clear();
    await login(null, form({ email: email("legacy"), password: PASSWORD })).catch(() => {});
    const other = jar.get(SESSION_COOKIE)!;
    jar.clear();
    await login(null, form({ email: email("legacy"), password: PASSWORD })).catch(() => {});
    expect(jar.get(SESSION_COOKIE)).not.toBe(other);
    expect(await changePassword(form({ current: "wrong", next: "New-Password-123", confirm: "New-Password-123" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await changePassword(form({ current: PASSWORD, next: "New-Password-123", confirm: "New-Password-123" }))).toMatchObject({ ok: true });
    const u = await db.user.findUniqueOrThrow({ where: { id: ids.legacy }, include: { sessions: true } });
    expect(u.mustChangePassword).toBe(false);
    expect(u.sessions).toHaveLength(1); // only this device
  });
});

describe("account administration", () => {
  it("is reserved to Super Admins", async () => {
    expect(await createUser(form({}))).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await loginAs("user");
    expect(await createUser(form({ name: "X", email: email("x"), password: "Long-enough-1" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await setToolAccess(ids.user, "docs", "ADMIN")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await updateUser(ids.user, { systemRole: "SUPER_ADMIN" })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("creates accounts with per-tool roles that must change their password", async () => {
    await loginAs("super");
    expect(await createUser(form({ name: "New", email: email("new"), password: "Long-enough-1", "tool:docs": "REVIEWER", "tool:tasks": "" }))).toMatchObject({ ok: true });
    const u = await db.user.findUniqueOrThrow({ where: { email: email("new") }, include: { toolAccess: true } });
    expect(u.mustChangePassword).toBe(true);
    expect(u.toolAccess.map((a) => [a.tool, a.role])).toEqual([["docs", "REVIEWER"]]);
    expect(await createUser(form({ name: "Dup", email: email("new"), password: "Long-enough-1" }))).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await createUser(form({ name: "Bad", email: email("bad"), password: "Long-enough-1", "tool:docs": "OWNER" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("grants, changes and revokes tool access; unknown tools or roles are rejected", async () => {
    await loginAs("super");
    expect(await setToolAccess(ids.user, "docs", "EDITOR")).toMatchObject({ ok: true });
    expect(await setToolAccess(ids.user, "docs", "REVIEWER")).toMatchObject({ ok: true });
    expect(await db.toolAccess.findUnique({ where: { userId_tool: { userId: ids.user, tool: "docs" } } })).toMatchObject({ role: "REVIEWER" });
    expect(await setToolAccess(ids.user, "docs", null)).toMatchObject({ ok: true });
    expect(await db.toolAccess.count({ where: { userId: ids.user, tool: "docs" } })).toBe(0);
    expect(await setToolAccess(ids.user, "crm", "ADMIN")).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await setToolAccess(ids.user, "tasks", "ROOT")).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("protects the last Super Admin and the admin's own account", async () => {
    await loginAs("super");
    expect(await updateUser(ids.super, { active: false })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await updateUser(ids.super, { systemRole: "USER" })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await resetPassword(ids.super)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  });

  it("locking an account and resetting a password sign the user out everywhere at once", async () => {
    await loginAs("user");
    expect(await getCurrentUser()).not.toBeNull();
    const userCookie = jar.get(SESSION_COOKIE)!;
    await loginAs("super");
    const reset = await resetPassword(ids.user);
    expect(reset).toMatchObject({ ok: true });
    expect((reset as { ok: true; data: { password: string } }).data.password).toHaveLength(14);
    jar.set(SESSION_COOKIE, userCookie);
    expect(await getCurrentUser()).toBeNull();
    // restore a known password for later tests
    await db.user.update({ where: { id: ids.user }, data: { passwordHash: await hashPassword(PASSWORD), mustChangePassword: false } });
    await loginAs("super");
    expect(await updateUser(ids.user, { active: false })).toMatchObject({ ok: true });
    expect(await db.session.count({ where: { userId: ids.user } })).toBe(0);
    await db.user.update({ where: { id: ids.user }, data: { active: true } });
  });

  it("writes every change to the shared audit log under the hub source", async () => {
    const rows = await db.auditLog.findMany({ where: { entityId: ids.user, action: { in: ["access.grant", "access.revoke", "user.reset_password"] } } });
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((r) => r.tool === "hub")).toBe(true);
  });
});
