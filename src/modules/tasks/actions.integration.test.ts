import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.8", "user-agent": "vitest" }),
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

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import type { Snapshot, TaskInput } from "@/modules/tasks/model";
import {
  approveProjectAccess,
  approveTaskAccess,
  createProject,
  createTask,
  deleteProject,
  deleteTask,
  getActivity,
  moveTask,
  refreshSnapshot,
  rescheduleTask,
  requestProjectAccess,
  requestTaskAccess,
  updateTask,
} from "@/modules/tasks/actions";

const tag = `tsk${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
type Who = "admin" | "manager" | "alice" | "bob" | "outsider";
const ids = {} as Record<Who, string>;
/** project shared by every test account (each task must belong to a project) */
let shared = "";
let publicSpace = "";
let publicEndpoint = "";
const email = (k: string) => `${tag}-${k}@test.local`;

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(who: Who) {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}
const input = (over: Partial<TaskInput> = {}): TaskInput => ({
  title: `Task ${tag}`,
  topic: "Test",
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  kind: "GENERAL",
  apiEndpointIds: [],
  assigneeId: null,
  dueDate: "",
  startDate: "",
  endDate: "",
  projectId: shared,
  ...over,
});
const data = (r: unknown) => (r as { ok: true; data: Snapshot }).data;
const mine = (s: Snapshot) => s.tasks.filter((t) => t.title.includes(tag) || t.topic === "Test");

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  const roles: Record<Who, string | null> = { admin: "ADMIN", manager: "MANAGER", alice: "MEMBER", bob: "MEMBER", outsider: null };
  for (const who of Object.keys(roles) as Who[]) {
    const role = roles[who];
    const u = await db.user.create({
      data: { email: email(who), name: who, passwordHash, ...(role ? { toolAccess: { create: { tool: "tasks", role } } } : { toolAccess: { create: { tool: "docs", role: "REVIEWER" } } }) },
    });
    ids[who] = u.id;
  }
  const members = (["admin", "manager", "alice", "bob"] as Who[]).map((w) => ({ userId: ids[w], state: "APPROVED" as const }));
  shared = (await db.taskProject.create({ data: { name: `${tag} shared`, ownerId: ids.admin, members: { create: members } } })).id;
  const space = await db.space.create({
    data: {
      slug: tag, title: `API ${tag}`, isPublic: true,
      apiVersions: { create: { label: "v1", isDefault: true, groups: { create: { slug: "users", title: "Users", endpoints: { create: { slug: "get-user", method: "GET", path: "/users/{id}", summary: "Get user", published: true } } } } } },
    },
    include: { apiVersions: { include: { groups: { include: { endpoints: true } } } } },
  });
  publicSpace = space.id;
  publicEndpoint = space.apiVersions[0].groups[0].endpoints[0].id;
});
afterAll(async () => {
  await db.task.deleteMany({ where: { topic: "Test" } });
  await db.taskProject.deleteMany({ where: { name: { startsWith: tag } } });
  await db.space.deleteMany({ where: { id: publicSpace } });
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(() => jar.clear());

describe("tool access", () => {
  it("rejects anonymous callers and accounts without the tool", async () => {
    expect(await createTask(input())).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await loginAs("outsider");
    expect(await createTask(input())).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("attaches a visible Docs endpoint and returns its exact documentation link", async () => {
    await loginAs("alice");
    const result = data(await createTask(input({ title: `API task ${tag}`, kind: "API", apiEndpointIds: [publicEndpoint] })));
    const task = result.tasks.find((t) => t.title === `API task ${tag}`)!;
    expect(task.apiEndpoints).toEqual([expect.objectContaining({ id: publicEndpoint, method: "GET", path: "/users/{id}", href: `/docs/${tag}/api/v1/users/get-user`, available: true })]);
    expect(result.apiEndpoints).toContainEqual(expect.objectContaining({ id: publicEndpoint }));
  });
});

describe("task permissions", () => {
  let taskId = "";

  it("a member creates a task and becomes its owner", async () => {
    await loginAs("alice");
    const r = await createTask(input({ title: `Alice ${tag}`, startDate: "2026-11-10", endDate: "2026-11-12", dueDate: "2026-11-12" }));
    expect(r).toMatchObject({ ok: true });
    const t = mine(data(r)).find((x) => x.title === `Alice ${tag}`)!;
    expect(t).toMatchObject({ ownerId: ids.alice, startDate: "2026-11-10", endDate: "2026-11-12", dueDate: "2026-11-12" });
    taskId = t.id;
  });

  it("rejects an end date before the start date and assignees without the tool", async () => {
    await loginAs("alice");
    expect(await createTask(input({ startDate: "2026-11-12", endDate: "2026-11-10" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await createTask(input({ assigneeId: ids.outsider }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("another member must ask to join; the owner approves; then they may edit", async () => {
    await loginAs("bob");
    expect(await updateTask(taskId, input({ title: "hijack" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await moveTask(taskId, "DONE", [taskId])).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await requestTaskAccess(taskId)).toMatchObject({ ok: true });
    expect(await approveTaskAccess(taskId, ids.bob)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } }); // cannot approve himself

    await loginAs("alice");
    expect(await approveTaskAccess(taskId, ids.bob)).toMatchObject({ ok: true });

    await loginAs("bob");
    expect(await updateTask(taskId, input({ title: `Alice ${tag}`, status: "IN_PROGRESS" }))).toMatchObject({ ok: true });
    expect(await deleteTask(taskId)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } }); // members never delete others' tasks
  });

  it("the assignee may edit without asking", async () => {
    await loginAs("manager");
    const r = data(await createTask(input({ title: `Assigned ${tag}`, assigneeId: ids.bob })));
    const t = mine(r).find((x) => x.title === `Assigned ${tag}`)!;
    await loginAs("bob");
    expect(await updateTask(t.id, input({ title: `Assigned ${tag}`, assigneeId: ids.bob, status: "DONE" }))).toMatchObject({ ok: true });
  });

  it("a manager edits any task but deletes only their own; an admin deletes anything", async () => {
    await loginAs("manager");
    expect(await updateTask(taskId, input({ title: `Alice ${tag}`, priority: "HIGH" }))).toMatchObject({ ok: true });
    expect(await deleteTask(taskId)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("admin");
    expect(await deleteTask(taskId)).toMatchObject({ ok: true });
    expect(await db.task.count({ where: { id: taskId } })).toBe(0);
  });

  it("drag & drop stores the column order", async () => {
    await loginAs("alice");
    let s = data(await createTask(input({ title: `A ${tag}` })));
    s = data(await createTask(input({ title: `B ${tag}` })));
    const a = mine(s).find((x) => x.title === `A ${tag}`)!;
    const b = mine(s).find((x) => x.title === `B ${tag}`)!;
    s = data(await moveTask(b.id, "REVIEW", [b.id]));
    s = data(await moveTask(a.id, "REVIEW", [a.id, b.id]));
    const review = s.tasks.filter((t) => t.status === "REVIEW" && [a.id, b.id].includes(t.id)).sort((x, y) => x.position - y.position);
    expect(review.map((t) => t.id)).toEqual([a.id, b.id]);
  });
});

describe("project permissions", () => {
  it("owner or manager approves members; only owner or admin deletes", async () => {
    await loginAs("alice");
    const p = data(await createProject({ name: `${tag} project`, description: "" })).projects.find((x) => x.name === `${tag} project`)!;
    expect(p.ownerId).toBe(ids.alice);

    await loginAs("bob");
    expect(await requestProjectAccess(p.id)).toMatchObject({ ok: true });
    expect(await approveProjectAccess(p.id, ids.bob)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await deleteProject(p.id)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    await loginAs("manager");
    expect(await approveProjectAccess(p.id, ids.bob)).toMatchObject({ ok: true });
    expect(await deleteProject(p.id)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    await loginAs("alice");
    expect(await deleteProject(p.id)).toMatchObject({ ok: true });
  });

  it("every change is in the audit log under the tasks tool", async () => {
    const n = await db.auditLog.count({ where: { tool: "tasks", userId: { in: Object.values(ids) } } });
    expect(n).toBeGreaterThan(5);
  });
});

describe("projects, rescheduling and change history", () => {
  afterAll(async () => {
    await db.taskActivity.deleteMany({ where: { actorId: { in: Object.values(ids) } } });
  });

  it("puts a task into a project only for project members (or managers)", async () => {
    await loginAs("alice");
    const p = data(await createProject({ name: `${tag} alpha`, description: "" })).projects.find((x) => x.name === `${tag} alpha`)!;
    const created = data(await createTask(input({ title: `In project ${tag}`, projectId: p.id, dueDate: "2026-11-09" })));
    expect(created.tasks.find((t) => t.title === `In project ${tag}`)?.projectId).toBe(p.id);

    await loginAs("bob"); // not a member of alpha
    expect(await createTask(input({ title: `Sneaky ${tag}`, projectId: p.id }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("manager");
    expect(await createTask(input({ title: `By manager ${tag}`, projectId: p.id }))).toMatchObject({ ok: true });
  });

  it("an update without projectId keeps the project; a task cannot lose its project", async () => {
    await loginAs("alice");
    const before = data(await createTask(input({ title: `Keep ${tag}` })));
    const p = before.projects.find((x) => x.name === `${tag} alpha`)!;
    const t = before.tasks.find((x) => x.title === `Keep ${tag}`)!;
    await updateTask(t.id, input({ title: `Keep ${tag}`, projectId: p.id }));
    const { projectId: _omit, ...withoutProject } = input({ title: `Keep ${tag}`, priority: "HIGH" });
    void _omit;
    const s = data(await updateTask(t.id, withoutProject));
    expect(s.tasks.find((x) => x.id === t.id)?.projectId).toBe(p.id);
    expect(await updateTask(t.id, input({ title: `Keep ${tag}`, projectId: "" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(data(await refreshSnapshot()).tasks.find((x) => x.id === t.id)?.projectId).toBe(p.id);
  });

  it("every task must belong to an existing project", async () => {
    await loginAs("alice");
    const { projectId: _omit, ...noProject } = input({ title: `Orphan ${tag}` });
    void _omit;
    expect(await createTask(noProject)).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await createTask(input({ title: `Orphan ${tag}`, projectId: "" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await createTask(input({ title: `Orphan ${tag}`, projectId: "does-not-exist" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    // the database enforces it as well
    await expect(db.task.create({ data: { title: `Orphan ${tag}`, topic: "Test" } as never })).rejects.toThrow();
  });

  it("a project that still has tasks cannot be deleted", async () => {
    await loginAs("alice");
    const s = data(await refreshSnapshot());
    const alpha = s.projects.find((x) => x.name === `${tag} alpha`)!;
    expect(s.tasks.some((t) => t.projectId === alpha.id)).toBe(true);
    expect(await deleteProject(alpha.id)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(data(await refreshSnapshot()).projects.some((x) => x.id === alpha.id)).toBe(true);
  });

  it("drag on the calendar changes only the due date and records it in the project history", async () => {
    await loginAs("alice");
    const s = data(await createTask(input({ title: `Move me ${tag}` })));
    const p = s.projects.find((x) => x.name === `${tag} alpha`)!;
    const t = s.tasks.find((x) => x.title === `In project ${tag}`)!;

    const after = data(await rescheduleTask(t.id, "2026-11-12"));
    expect(after.tasks.find((x) => x.id === t.id)).toMatchObject({ dueDate: "2026-11-12", title: t.title, status: t.status });
    expect(await rescheduleTask(t.id, "12/11/2026")).toMatchObject({ ok: false, error: { code: "VALIDATION" } });

    const history = (await getActivity({ projectId: p.id })) as { ok: true; data: { items: { kind: string; subject: string; changes: { field: string; from: string; to: string }[] }[] } };
    expect(history.ok).toBe(true);
    const moved = history.data.items.find((a) => a.kind === "task.reschedule" && a.subject === t.title)!;
    expect(moved.changes).toEqual([{ field: "dueDate", label: "Hạn chót", from: "09/11/2026", to: "12/11/2026" }]);
    expect(history.data.items.some((a) => a.kind === "project.create")).toBe(true);

    // someone who may not edit the task cannot move it
    await loginAs("bob");
    expect(await rescheduleTask(t.id, "2026-11-20")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("history describes field changes with readable values and survives task deletion", async () => {
    await loginAs("alice");
    let s = data(await createTask(input({ title: `Hist ${tag}` })));
    const t = s.tasks.find((x) => x.title === `Hist ${tag}`)!;
    s = data(await updateTask(t.id, input({ title: `Hist ${tag}`, assigneeId: ids.bob, status: "IN_PROGRESS" })));
    await deleteTask(t.id);

    const r = (await getActivity({ taskId: t.id })) as { ok: true; data: { items: { kind: string; changes: { field: string; from: string; to: string }[] }[] } };
    expect(r.data.items.map((a) => a.kind)).toEqual(["task.delete", "task.update", "task.create"]);
    const update = r.data.items[1].changes;
    expect(update).toContainEqual({ field: "assigneeId", label: "Phụ trách", from: "Chưa giao", to: "bob" });
    expect(update).toContainEqual({ field: "status", label: "Trạng thái", from: "Cần làm", to: "Đang làm" });
  });

  it("history is only readable with access to the tool", async () => {
    await loginAs("outsider");
    expect(await getActivity({})).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });
});
