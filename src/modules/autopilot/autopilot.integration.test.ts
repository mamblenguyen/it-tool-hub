import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "vitest" }),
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

const WORKER_TOKEN = "vitest-worker-token-0123456789abcdef";
process.env.AUTOPILOT_WORKER_TOKEN = WORKER_TOKEN;

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { POST } from "@/app/api/autopilot/worker/route";
import { addProject, addTask, approveTasks, deleteTask, editTask, markDone, rejectTask, requestScan, setPause } from "./actions";
import type { Snapshot } from "./model";

const tag = `ap${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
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

/** Gọi cổng worker như worker thật (Bearer token) */
async function worker(body: unknown, token: string | null = WORKER_TOKEN) {
  const res = await POST(
    new Request("http://hub.test/api/autopilot/worker", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the response shape depends on the op; tests assert on it
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}

let projectId = "";
/** Tạo một việc đã xác nhận (approved) trong dự án READY */
async function approvedTask(title: string) {
  const t = await db.autopilotTask.create({ data: { projectId, title: `${tag} ${title}`, status: "approved", approvedAt: new Date() } });
  return t.id;
}

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  await db.user.create({ data: { email: email("admin"), name: "admin", passwordHash, toolAccess: { create: { tool: "autopilot", role: "ADMIN" } } } });
  await db.user.create({ data: { email: email("outsider"), name: "outsider", passwordHash, toolAccess: { create: { tool: "docs", role: "REVIEWER" } } } });
});
afterAll(async () => {
  await db.autopilotProject.deleteMany({ where: { name: { startsWith: tag } } }); // việc + báo cáo xóa theo (cascade)
  await db.autopilotWorker.deleteMany({ where: { id: "main" } });
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(() => jar.clear());

describe("access", () => {
  it("rejects anonymous callers and accounts without the Autopilot role", async () => {
    expect(await addProject({ source: "/srv/x" })).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await loginAs("outsider");
    expect(await addProject({ source: "/srv/x" })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await setPause(10)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("refuses sources that git would read as an option", async () => {
    await loginAs("admin");
    expect(await addProject({ source: "--upload-pack=evil" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });
});

describe("worker endpoint authentication", () => {
  it("is closed without the right bearer token", async () => {
    expect((await worker({ op: "sync" }, null)).status).toBe(401);
    expect((await worker({ op: "sync" }, "wrong-token-0123456789abcdefghij")).status).toBe(401);
    expect((await worker({ op: "nope" })).status).toBe(400);
  });

  it("is closed when the server has no token configured", async () => {
    const saved = process.env.AUTOPILOT_WORKER_TOKEN;
    delete process.env.AUTOPILOT_WORKER_TOKEN;
    try {
      expect((await worker({ op: "sync" }, "")).status).toBe(401);
    } finally {
      process.env.AUTOPILOT_WORKER_TOKEN = saved;
    }
  });
});

describe("project and task flow", () => {
  it("only lets a verified project run work, then queues approved tasks for the worker", async () => {
    await loginAs("admin");
    const added = snap(await addProject({ source: "/home/autopilot/demo", name: `${tag} demo` }));
    const p = added.projects.find((x) => x.name === `${tag} demo`)!;
    expect(p.state).toBe("PENDING");
    projectId = p.id;

    const withTask = snap(await addTask({ projectId, title: "Fix the bug", description: "details", priority: "high" }));
    const task = withTask.tasks.find((t) => t.title === "Fix the bug")!;
    expect(task.status).toBe("todo");

    // chưa được worker kiểm tra → không xác nhận được
    const early = (await approveTasks([task.id])) as { ok: true; data: { approved: number } };
    expect(early.data.approved).toBe(0);
    expect(await requestScan(projectId)).toMatchObject({ ok: false, error: { code: "BAD_REQUEST" } });

    // worker kiểm tra repo xong
    const sync = await worker({ op: "sync", running: [] });
    expect(sync.json.projects.find((x: { id: string }) => x.id === projectId)).toMatchObject({ state: "PENDING", source: "/home/autopilot/demo" });
    await worker({ op: "project_ready", projectId, ok: true, patch: { path: "/home/autopilot/demo", baseBranch: "main", checks: ["npm test"], setup: "", links: [], push: false } });

    const ok = (await approveTasks([task.id])) as { ok: true; data: Snapshot & { approved: number } };
    expect(ok.data.approved).toBe(1);
    expect(ok.data.tasks.find((t) => t.id === task.id)?.status).toBe("approved");

    const after = await worker({ op: "sync", running: [] });
    expect(after.json.projects.find((x: { id: string }) => x.id === projectId)).toMatchObject({ state: "READY", baseBranch: "main", checks: ["npm test"] });
    expect(after.json.tasks).toContainEqual(expect.objectContaining({ id: task.id, status: "approved", priority: "high" }));
  });

  it("marks a project the worker cannot use as an error", async () => {
    const p = await db.autopilotProject.create({ data: { name: `${tag} bad`, source: "/etc" } });
    await worker({ op: "project_ready", projectId: p.id, ok: false, error: "outside allowed folders" });
    expect(await db.autopilotProject.findUnique({ where: { id: p.id } })).toMatchObject({ state: "ERROR", error: "outside allowed folders" });
  });

  it("does not allow editing or deleting a task once it is handed to the worker", async () => {
    await loginAs("admin");
    const id = await approvedTask("locked");
    expect(await editTask({ id, title: "new", description: "", priority: "low" })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    await db.autopilotTask.update({ where: { id }, data: { status: "running" } });
    expect(await deleteTask(id)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await markDone(id)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  });
});

describe("worker task lifecycle", () => {
  it("lets exactly one claim win and reports results back", async () => {
    const id = await approvedTask("claim");
    const [a, b] = await Promise.all([worker({ op: "claim", taskId: id }), worker({ op: "claim", taskId: id })]);
    expect([a.json.ok, b.json.ok].sort()).toEqual([false, true]);

    await worker({ op: "task_update", taskId: id, log: "line 1\n" });
    await worker({ op: "task_update", taskId: id, log: "line 2\n" });
    const done = await worker({ op: "task_update", taskId: id, patch: { status: "review", result: "fixed", stat: " a.js | 2 +-", prUrl: "https://github.com/x/y/pull/1", branch: "ai/x" }, diff: "diff --git a/a.js b/a.js" });
    expect(done.status).toBe(200);
    const t = await db.autopilotTask.findUniqueOrThrow({ where: { id } });
    expect(t).toMatchObject({ status: "review", result: "fixed", prUrl: "https://github.com/x/y/pull/1", branch: "ai/x", log: "line 1\nline 2\n", diff: "diff --git a/a.js b/a.js" });
    expect(t.finishedAt).not.toBeNull();
  });

  it("keeps a rejected task rejected and tells the worker to stop it", async () => {
    await loginAs("admin");
    const id = await approvedTask("reject");
    expect((await worker({ op: "claim", taskId: id })).json.ok).toBe(true);
    expect(snap(await rejectTask(id)).tasks.find((x) => x.id === id)?.status).toBe("rejected");

    const sync = await worker({ op: "sync", running: [id] });
    expect(sync.json.cancel).toContain(id);

    await worker({ op: "task_update", taskId: id, patch: { status: "review", result: "late" } });
    expect(await db.autopilotTask.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "rejected", result: "" });
  });

  it("will not claim a task the user has not approved", async () => {
    const t = await db.autopilotTask.create({ data: { projectId, title: `${tag} todo`, status: "todo" } });
    expect((await worker({ op: "claim", taskId: t.id })).json.ok).toBe(false);
  });

  it("puts a running task back in the queue when the worker no longer holds it", async () => {
    const id = await approvedTask("orphan");
    await worker({ op: "claim", taskId: id });
    await db.autopilotTask.update({ where: { id }, data: { startedAt: new Date(Date.now() - 5 * 60_000) } });
    await worker({ op: "sync", running: [] });
    expect((await db.autopilotTask.findUniqueOrThrow({ where: { id } })).status).toBe("approved");

    // việc vừa nhận (chưa quá 90 giây) thì để yên
    const fresh = await approvedTask("fresh");
    await worker({ op: "claim", taskId: fresh });
    await worker({ op: "sync", running: [] });
    expect((await db.autopilotTask.findUniqueOrThrow({ where: { id: fresh } })).status).toBe("running");
  });
});

describe("scan report", () => {
  it("stores the report and proposes only new tasks", async () => {
    await db.autopilotTask.create({ data: { projectId, title: `${tag} Add tests`, status: "todo" } });
    const r = await worker({
      op: "scan_done",
      projectId,
      markScanned: true,
      date: "2026-11-26",
      report: "Tình trạng ổn.",
      tasks: [{ title: `${tag} add tests` }, { title: `${tag} Update deps`, description: "npm audit", priority: "low" }],
    });
    expect(r.json).toMatchObject({ ok: true, added: 1 });
    const proposed = await db.autopilotTask.findMany({ where: { projectId, status: "proposed" } });
    expect(proposed).toEqual([expect.objectContaining({ title: `${tag} Update deps`, source: "ai", priority: "low" })]);
    expect(await db.autopilotReport.count({ where: { projectId } })).toBe(1);
    expect((await db.autopilotProject.findUniqueOrThrow({ where: { id: projectId } })).lastScanDate).toBe("2026-11-26");
  });

  it("clears a requested scan even when the scan failed", async () => {
    await db.autopilotProject.update({ where: { id: projectId }, data: { scanRequestedAt: new Date() } });
    await worker({ op: "scan_done", projectId, markScanned: false, date: "2026-11-27" });
    const p = await db.autopilotProject.findUniqueOrThrow({ where: { id: projectId } });
    expect(p.scanRequestedAt).toBeNull();
    expect(p.lastScanDate).toBe("2026-11-26"); // quét lỗi không được đánh dấu là đã quét
  });
});

describe("pause", () => {
  it("is visible to the worker through the sync response", async () => {
    await loginAs("admin");
    const paused = snap(await setPause(30));
    expect(paused.worker.pausedUntil).not.toBeNull();
    const sync = await worker({ op: "sync", running: [] });
    expect(sync.json.config.pausedUntil).toBeGreaterThan(Date.now());
    expect(snap(await setPause(0)).worker.pausedUntil).toBeNull();
  });
});

describe("scan does not propose work that already exists", () => {
  it("skips tasks that are done / rejected / failed, even when Claude words them differently", async () => {
    const mk = (title: string, status: string) => db.autopilotTask.create({ data: { projectId, title: `${tag} ${title}`, status } });
    await mk("Giới hạn số lần thử đăng nhập/đăng ký", "done");
    await mk("Kiểm tra trạng thái đơn khi cập nhật paymentStatus", "rejected");
    await mk("Chống dùng vượt lượt coupon khi đặt đơn đồng thời", "failed");

    const r = await worker({
      op: "scan_done",
      projectId,
      markScanned: false,
      date: "2026-11-28",
      report: "Quét lại.",
      tasks: [
        { title: `${tag} giới hạn số lần thử đăng nhập và đăng ký` }, // đã xong, diễn đạt khác
        { title: `${tag} Kiểm tra trạng thái đơn khi cập nhật paymentStatus` }, // đã bị từ chối
        { title: `${tag} Chống dùng vượt lượt coupon khi đặt đơn đồng thời` }, // đã lỗi
        { title: `${tag} Thêm chỉ mục cho bảng orders theo userId`, priority: "low" }, // thật sự mới
        { title: `${tag} Thêm chỉ mục cho bảng orders theo userId` }, // trùng ngay trong lần quét này
      ],
    });
    expect(r.json).toMatchObject({ ok: true, added: 1 });
    const fresh = await db.autopilotTask.findMany({ where: { projectId, title: { contains: "chỉ mục cho bảng orders" } } });
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toMatchObject({ status: "proposed", source: "ai" });
  });

  it("sends the history of finished tasks to the worker so Claude can be told about them", async () => {
    const sync = await worker({ op: "sync", running: [] });
    const history = sync.json.history as { projectId: string; title: string; status: string }[];
    expect(history).toContainEqual(expect.objectContaining({ projectId, title: `${tag} Giới hạn số lần thử đăng nhập/đăng ký`, status: "done" }));
    expect(history.map((h) => h.status).every((s) => ["done", "failed", "rejected"].includes(s))).toBe(true);
  });
});
