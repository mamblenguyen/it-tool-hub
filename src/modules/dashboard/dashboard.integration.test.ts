import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { db } from "@/core/db";
import type { HubUser } from "@/core/auth/session";
import { loadDashboard } from "./service";

const tag = `db${Date.now().toString(36)}`;
let userId = "";
let projectId = "";

const hubUser = (over: Partial<HubUser>): HubUser => ({ id: userId, email: `${tag}@test.local`, name: "Tester", systemRole: "USER", mustChangePassword: false, tools: {}, workspaceId: "internal", workspaceRole: "MEMBER", isCustomer: false, ...over });
const day = (offset: number) => new Date(`${new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`);

beforeAll(async () => {
  const u = await db.user.create({ data: { email: `${tag}@test.local`, name: "Tester", passwordHash: "x" } });
  userId = u.id;
  const p = await db.taskProject.create({ data: { name: `${tag}-proj` } });
  projectId = p.id;
  await db.task.createMany({
    data: [
      { title: "trễ hạn", status: "IN_PROGRESS", priority: "HIGH", projectId, assigneeId: userId, dueDate: day(-2) },
      { title: "sắp đến hạn", status: "TODO", projectId, assigneeId: userId, dueDate: day(3) },
      { title: "xong", status: "DONE", projectId, assigneeId: userId },
      { title: "chờ duyệt", status: "REVIEW", projectId },
    ],
  });
});

afterAll(async () => {
  await db.task.deleteMany({ where: { projectId } });
  await db.taskProject.deleteMany({ where: { id: projectId } });
  await db.user.deleteMany({ where: { id: userId } });
});

describe("loadDashboard", () => {
  it("only loads the blocks the account is allowed to see", async () => {
    const none = await loadDashboard(hubUser({}));
    expect(none).toEqual({ tasks: null, system: null, news: null });

    const some = await loadDashboard(hubUser({ tools: { tasks: "MEMBER" } }));
    expect(some.tasks).not.toBeNull();
    expect(some.system).toBeNull();
    expect(some.news).toBeNull();
  });

  it("counts tasks by status, overdue and due-soon, and lists my open tasks by due date", async () => {
    const d = (await loadDashboard(hubUser({ tools: { tasks: "MEMBER" } }))).tasks!;
    expect(d.counts.IN_PROGRESS).toBeGreaterThanOrEqual(1);
    expect(d.counts.REVIEW).toBeGreaterThanOrEqual(1);
    expect(d.overdue).toBeGreaterThanOrEqual(1);
    expect(d.dueSoon).toBeGreaterThanOrEqual(1);
    expect(d.total).toBe(Object.values(d.counts).reduce((a, b) => a + b, 0));
    expect(d.mine.map((m) => m.title)).toEqual(["trễ hạn", "sắp đến hạn"]); // việc đã xong không có trong danh sách
    const proj = d.projects.find((p) => p.id === projectId);
    expect(proj).toMatchObject({ total: 4, done: 1 });
    expect(d.doneByDay).toHaveLength(7);
    expect(d.heat).toHaveLength(98);
    expect(d.criticalOpen).toBeTypeOf("number");
  });

  it("gives Super Admin the system block with a database reading", async () => {
    const d = await loadDashboard(hubUser({ systemRole: "SUPER_ADMIN" }));
    expect(d.system).not.toBeNull();
    expect(d.system!.dbMs).toBeTypeOf("number");
    expect(d.system!.users).toBeGreaterThanOrEqual(1);
  });
});
