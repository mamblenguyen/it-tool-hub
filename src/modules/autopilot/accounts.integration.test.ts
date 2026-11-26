import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.10", "user-agent": "vitest" }),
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

const WORKER_TOKEN = "vitest-accounts-token-0123456789abcdef";
process.env.AUTOPILOT_WORKER_TOKEN = WORKER_TOKEN;
process.env.AUTOPILOT_SECRET_KEY = "vitest-secret-key-0123456789abcdef";

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { POST } from "@/app/api/autopilot/worker/route";
import { addAccount, addProject, deleteAccount, moveAccount, recheckAccount, updateAccount, updateProject } from "./actions";
import { loadSnapshot } from "./service";
import type { Snapshot } from "./model";

const tag = `ac${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const CLAUDE_TOKEN = "sk-ant-oat01-" + "a".repeat(40) + "WXYZ";
const GITHUB_TOKEN = "github_pat_" + "b".repeat(30) + "7777";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(who: "admin" | "outsider") {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}
const snap = (r: unknown) => (r as { ok: true; data: Snapshot }).data;

type Json = Record<string, unknown> & { projects?: { id: string; githubAccountId: string | null }[]; accounts?: unknown[]; token?: string; kind?: string };
async function worker(body: unknown, token: string | null = WORKER_TOKEN): Promise<{ status: number; json: Json }> {
  const res = await POST(
    new Request("http://hub.test/api/autopilot/worker", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: (await res.json()) as Json };
}

const acct = (s: Snapshot, label: string) => s.accounts.find((a) => a.label === label)!;
let projectId = "";

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  await db.user.create({ data: { email: email("admin"), name: "admin", passwordHash, toolAccess: { create: { tool: "autopilot", role: "ADMIN" } } } });
  await db.user.create({ data: { email: email("outsider"), name: "outsider", passwordHash, toolAccess: { create: { tool: "docs", role: "REVIEWER" } } } });
  projectId = (await db.autopilotProject.create({ data: { name: `${tag} demo`, source: "/home/autopilot/demo", state: "READY", path: "/home/autopilot/demo", checks: ["npm test"] } })).id;
});
afterAll(async () => {
  await db.autopilotProject.deleteMany({ where: { name: { startsWith: tag } } });
  await db.autopilotAccount.deleteMany({ where: { label: { startsWith: tag } } });
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(() => jar.clear());

describe("adding accounts", () => {
  it("is only available to Autopilot admins and never accepts an Anthropic API key", async () => {
    expect(await addAccount({ kind: "claude", label: `${tag} x`, secret: CLAUDE_TOKEN })).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await loginAs("outsider");
    expect(await addAccount({ kind: "claude", label: `${tag} x`, secret: CLAUDE_TOKEN })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    await loginAs("admin");
    const apiKey = await addAccount({ kind: "claude", label: `${tag} api`, secret: "sk-ant-api03-" + "c".repeat(40) });
    expect(apiKey).toMatchObject({ ok: false, error: { code: "VALIDATION", fields: { secret: expect.stringContaining("API key") } } });
    expect(await addAccount({ kind: "claude", label: `${tag} short`, secret: "too-short" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await addAccount({ kind: "claude", label: `${tag} space`, secret: "has space inside the token value here" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await db.autopilotAccount.count({ where: { label: { startsWith: tag } } })).toBe(0);
  });

  it("stores the token encrypted, shows only a hint, and hands the plain token only to the worker", async () => {
    await loginAs("admin");
    const snapshot = snap(await addAccount({ kind: "claude", label: `${tag} claude 2`, secret: CLAUDE_TOKEN }));
    const a = acct(snapshot, `${tag} claude 2`);
    expect(a).toMatchObject({ kind: "claude", hint: "WXYZ", status: "pending", enabled: true });
    expect(JSON.stringify(snapshot)).not.toContain(CLAUDE_TOKEN);

    const row = await db.autopilotAccount.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.secretEnc.startsWith("v1:")).toBe(true);
    expect(row.secretEnc).not.toContain("sk-ant-oat01");

    const sync = await worker({ op: "sync", running: [] });
    expect(JSON.stringify(sync.json)).not.toContain(CLAUDE_TOKEN); // đồng bộ chỉ có thông tin nhận diện
    expect(sync.json.accounts).toContainEqual(expect.objectContaining({ id: a.id, kind: "claude", status: "pending", enabled: true }));

    expect((await worker({ op: "credential", accountId: a.id }, null)).status).toBe(401);
    expect((await worker({ op: "credential", accountId: a.id })).json).toEqual({ kind: "claude", token: CLAUDE_TOKEN });
  });
});

describe("handing tokens to the worker", () => {
  it("refuses a disabled account, and flags one whose key can no longer decrypt it", async () => {
    await loginAs("admin");
    const a = acct(snap(await addAccount({ kind: "claude", label: `${tag} claude 3`, secret: "sk-ant-oat01-" + "d".repeat(40) })), `${tag} claude 3`);
    await updateAccount({ id: a.id, label: a.label, enabled: false, priority: a.priority });
    expect((await worker({ op: "credential", accountId: a.id })).status).toBe(404);
    await updateAccount({ id: a.id, label: a.label, enabled: true, priority: a.priority });

    const savedKey = process.env.AUTOPILOT_SECRET_KEY;
    process.env.AUTOPILOT_SECRET_KEY = "a-different-key-0123456789abcdef";
    try {
      expect((await worker({ op: "credential", accountId: a.id })).status).toBe(409);
    } finally {
      process.env.AUTOPILOT_SECRET_KEY = savedKey;
    }
    expect(await db.autopilotAccount.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "invalid", lastError: expect.stringContaining("nhập lại") });
  });
});

describe("account state reported by the worker", () => {
  it("records verified, limited until a time, and invalid; recheck puts it back to pending", async () => {
    const a = await db.autopilotAccount.findFirstOrThrow({ where: { label: `${tag} claude 2` } });

    await worker({ op: "account_report", accountId: a.id, status: "limited", until: Date.now() + 30 * 60_000, message: "usage limit" });
    await loginAs("admin");
    const limited = acct(await loadSnapshot(), `${tag} claude 2`);
    expect(limited).toMatchObject({ status: "limited", lastError: "usage limit" });
    expect(new Date(limited.limitedUntil!).getTime()).toBeGreaterThan(Date.now());

    await worker({ op: "account_report", accountId: a.id, status: "ok", login: "octo" });
    expect(acct(await loadSnapshot(), `${tag} claude 2`)).toMatchObject({ status: "ok", limitedUntil: null, lastError: "", login: "octo" });

    await worker({ op: "account_report", accountId: a.id, status: "invalid", message: "bad token" });
    expect(await db.autopilotAccount.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "invalid", lastError: "bad token" });

    await recheckAccount(a.id);
    expect(await db.autopilotAccount.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "pending", lastError: "" });
  });

  it("reorders accounts of the same kind", async () => {
    await loginAs("admin");
    const order = async () => (await db.autopilotAccount.findMany({ where: { kind: "claude", label: { startsWith: tag } }, orderBy: { priority: "asc" } })).map((x) => x.id);
    const before = await order();
    expect(before.length).toBeGreaterThanOrEqual(2);
    await moveAccount(before[1], "up");
    const after = await order();
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);
  });
});

describe("GitHub accounts and projects", () => {
  it("assigns a GitHub account to a project, rejects other kinds, and falls back when the account is deleted", async () => {
    await loginAs("admin");
    const gh = acct(snap(await addAccount({ kind: "github", label: `${tag} github`, secret: GITHUB_TOKEN })), `${tag} github`);
    const claudeId = (await db.autopilotAccount.findFirstOrThrow({ where: { kind: "claude", label: { startsWith: tag } } })).id;
    const base = { id: projectId, name: `${tag} demo`, checks: ["npm test"], setup: "", push: false, pr: true, autoScan: true };

    expect(await updateProject({ ...base, githubAccountId: claudeId })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await updateProject({ ...base, githubAccountId: "does-not-exist" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(snap(await updateProject({ ...base, githubAccountId: gh.id })).projects.find((p) => p.id === projectId)?.githubAccountId).toBe(gh.id);

    const sync = await worker({ op: "sync", running: [] });
    expect(sync.json.projects?.find((p) => p.id === projectId)?.githubAccountId).toBe(gh.id);
    expect((await worker({ op: "credential", accountId: gh.id })).json).toEqual({ kind: "github", token: GITHUB_TOKEN });

    // dự án ngoài tài khoản mặc định: chọn tài khoản GitHub ngay lúc thêm
    const created = snap(await addProject({ source: "https://github.com/other-org/private-repo.git", name: `${tag} ext`, githubAccountId: gh.id }));
    expect(created.projects.find((p) => p.name === `${tag} ext`)).toMatchObject({ githubAccountId: gh.id, state: "PENDING" });

    // xóa tài khoản: dự án quay về dùng đăng nhập GitHub sẵn có trên máy worker
    expect(snap(await deleteAccount(gh.id)).projects.find((p) => p.id === projectId)?.githubAccountId).toBeNull();
  });
});
