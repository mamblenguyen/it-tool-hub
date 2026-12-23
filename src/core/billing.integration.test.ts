import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { getCurrentUser } from "@/core/auth/session";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { addMember, register } from "@/core/actions/billing";
import { setToolAccess } from "@/core/actions/admin";
import { syncWorkspaceAccess } from "@/core/billing";
import { dispatchReminders } from "@/modules/reminders/dispatch";
import { isPushEndpoint } from "@/modules/reminders/push";
import { addReminder, deleteReminder } from "@/modules/reminders/actions";
import { TOOL_KEYS } from "@/core/tools/registry";
import { createProject, createTask, deleteTask, getActivity, refreshSnapshot, updateTask } from "@/modules/tasks/actions";
import { deleteSpace, saveSpace } from "@/modules/docs/actions/structure";
import { memberSpaceIds, listVisibleSpaces } from "@/modules/docs/auth/access";
import { getCurrentUser as getDocsUser } from "@/modules/docs/auth/session";
import { search } from "@/modules/docs/services/search";
import type { Snapshot, TaskInput } from "@/modules/tasks/model";

const tag = `bil${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(who: string) {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}
const snapshot = (r: unknown) => (r as { ok: true; data: Snapshot }).data;
const taskInput = (projectId: string, over: Partial<TaskInput> = {}): TaskInput => ({
  title: `Task ${tag}`, topic: "Test", description: "", status: "TODO", priority: "MEDIUM", kind: "GENERAL",
  apiEndpointIds: [], assigneeId: null, dueDate: "", startDate: "", endDate: "", projectId, ...over,
});

const workspaces: Record<"a" | "b", string> = { a: "", b: "" };
const users: Record<"a" | "b", string> = { a: "", b: "" };

beforeAll(async () => {
  for (const k of ["a", "b"] as const) {
    workspaces[k] = (await db.workspace.create({ data: { name: `${tag}-${k}` } })).id;
    users[k] = (await db.user.create({ data: { email: email(k), name: `Khách ${k}`, passwordHash: await hashPassword(PASSWORD), workspaceId: workspaces[k], workspaceRole: "OWNER" } })).id;
    await syncWorkspaceAccess(workspaces[k]);
  }
});

afterAll(async () => {
  const ids = Object.values(workspaces);
  await db.task.deleteMany({ where: { project: { workspaceId: { in: ids } } } });
  await db.taskProject.deleteMany({ where: { workspaceId: { in: ids } } });
  await db.space.deleteMany({ where: { workspaceId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { userId: { in: Object.values(users) } } });
  await db.user.deleteMany({ where: { workspaceId: { in: ids } } });
  await db.workspace.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("miễn phí cho mọi người", () => {
  it("tài khoản đăng ký dùng được mọi tool, không cần gói hay thuê bao", async () => {
    await loginAs("a");
    const user = (await getCurrentUser())!;
    expect(Object.keys(user.tools).sort()).toEqual([...TOOL_KEYS].sort());
    expect(user).toMatchObject({ isCustomer: true, systemRole: "USER", tools: { tasks: "ADMIN", docs: "ADMIN" } });
  });
});

describe("hai khách không thấy dữ liệu của nhau", () => {
  let projectA = "";
  let taskA = "";
  let spaceA = "";

  beforeAll(async () => {

    await loginAs("a");
    projectA = snapshot(await createProject({ name: `Bí mật ${tag}`, description: "" })).projects[0].id;
    taskA = snapshot(await createTask(taskInput(projectA))).tasks[0].id;
    await saveSpace(null, form({ title: `Space ${tag}`, slug: `${tag}-a`, description: "" }));
    spaceA = (await db.space.findUniqueOrThrow({ where: { slug: `${tag}-a` } })).id;
    await db.document.create({ data: { spaceId: spaceA, slug: "d", title: `needle ${tag}`, content: "x", status: "PUBLISHED" } });
  });

  it("dữ liệu mới thuộc đúng không gian của người tạo", async () => {
    expect((await db.taskProject.findUniqueOrThrow({ where: { id: projectA } })).workspaceId).toBe(workspaces.a);
    expect((await db.space.findUniqueOrThrow({ where: { id: spaceA } })).workspaceId).toBe(workspaces.a);
  });

  it("Công việc: khách B không đọc, tạo, sửa, xóa được của khách A", async () => {
    await loginAs("b");
    const s = snapshot(await refreshSnapshot());
    expect(s.projects).toEqual([]);
    expect(s.tasks).toEqual([]);
    expect(s.people.map((p) => p.id)).toEqual([users.b]);
    expect((await createTask(taskInput(projectA))).ok).toBe(false);
    expect((await updateTask(taskA, taskInput(projectA, { title: "hack" }))).ok).toBe(false);
    expect((await deleteTask(taskA)).ok).toBe(false);
    const history = await getActivity({ projectId: projectA });
    expect(history.ok && history.data.items).toEqual([]);
    expect((await db.task.findUniqueOrThrow({ where: { id: taskA } })).title).toBe(`Task ${tag}`);
  });

  it("Tài liệu: khách B (dù là ADMIN của mình) không thấy, không xóa được space của A", async () => {
    await loginAs("b");
    const docsUser = await getDocsUser();
    expect(await memberSpaceIds(docsUser)).toEqual([]);
    expect((await listVisibleSpaces(docsUser)).map((s) => s.id)).not.toContain(spaceA);
    expect((await deleteSpace(spaceA)).ok).toBe(false);
    expect((await saveSpace(spaceA, form({ title: "hack", slug: `${tag}-a`, description: "" }))).ok).toBe(false);
    expect((await search(`needle ${tag}`, { scope: [], workspaceId: workspaces.b })).docs).toEqual([]);
    expect((await search(`needle ${tag}`, { scope: [] })).docs).toEqual([]);
    expect(await db.space.count({ where: { id: spaceA } })).toBe(1);
  });
});

describe("tự đăng ký", () => {
  const signup = () => register(null, form({ name: "Người mới", email: email("new"), password: PASSWORD, accept: "on" }));
  let created = "";

  afterAll(async () => {
    await db.toolSetting.deleteMany({ where: { tool: "billing" } });
    if (!created) return;
    await db.auditLog.deleteMany({ where: { user: { workspaceId: created } } });
    await db.user.deleteMany({ where: { workspaceId: created } });
    await db.workspace.delete({ where: { id: created } });
  });

  it("đóng đăng ký thì không tạo được tài khoản", async () => {
    jar.clear();
    await db.toolSetting.deleteMany({ where: { tool: "billing" } });
    expect(await signup()).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await db.user.count({ where: { email: email("new") } })).toBe(0);
  });

  it("mở đăng ký: dùng được ngay mọi tool, chủ đội thêm được thành viên", async () => {
    await db.toolSetting.create({ data: { tool: "billing", key: "SIGNUP_ENABLED", value: "true" } });
    jar.clear();
    await resetRateLimits();
    await expect(signup()).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/tools" });
    const owner = (await getCurrentUser())!;
    created = owner.workspaceId;
    expect(owner).toMatchObject({ isCustomer: true, workspaceRole: "OWNER", systemRole: "USER" });
    expect(Object.keys(owner.tools)).toHaveLength(TOOL_KEYS.length);
    // người đăng ký không tự cấp quyền quản trị cho mình được
    expect((await setToolAccess(owner.id, "voice", "USER")).ok).toBe(false);

    expect((await addMember(form({ name: "m1", email: email("m1"), password: PASSWORD }))).ok).toBe(true);
    const m1 = await db.user.findUniqueOrThrow({ where: { email: email("m1") }, include: { toolAccess: true } });
    expect(m1.workspaceId).toBe(created);
    expect(m1.toolAccess.find((a) => a.tool === "tasks")?.role).toBe("MEMBER");
  });
});

describe("nhắc việc", () => {
  let trialWs = "";

  beforeAll(async () => {
    trialWs = (await db.workspace.create({ data: { name: `${tag}-nhac` } })).id;
    await db.user.create({ data: { email: email("trial"), name: "Nhắc", passwordHash: await hashPassword(PASSWORD), workspaceId: trialWs, workspaceRole: "OWNER" } });
    await syncWorkspaceAccess(trialWs);
    await loginAs("trial");
  });

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { user: { workspaceId: trialWs } } });
    await db.user.deleteMany({ where: { workspaceId: trialWs } });
    await db.workspace.delete({ where: { id: trialWs } });
  });

  it("lời nhắc gửi đúng một lần rồi chuyển sang kỳ sau; không xóa được của người khác", async () => {
    const vn = new Date(Date.now() + 7 * 3_600_000);
    expect((await addReminder(form({ title: `Giỗ ${tag}`, note: "", calendar: "SOLAR", repeat: "YEARLY", day: String(vn.getUTCDate() === 29 && vn.getUTCMonth() === 1 ? 28 : vn.getUTCDate()), month: String(vn.getUTCMonth() + 1), year: "2026", daysBefore: "0", hour: "23" }))).ok).toBe(true);
    const mine = await db.reminder.findFirstOrThrow({ where: { title: `Giỗ ${tag}` } });
    const now = new Date(Date.now() + 2 * 86_400_000);
    const sent: string[] = [];
    const send = async (userId: string) => void sent.push(userId);
    await Promise.all([dispatchReminders(now, send), dispatchReminders(now, send)]);
    expect(sent.filter((id) => id === mine.userId)).toHaveLength(1);
    const after = await db.reminder.findUniqueOrThrow({ where: { id: mine.id } });
    expect(after.eventDate!.getUTCFullYear()).toBe(mine.eventDate!.getUTCFullYear() + 1);

    await loginAs("a");
    await deleteReminder(mine.id);
    expect(await db.reminder.count({ where: { id: mine.id } })).toBe(1);
  });

  it("chỉ nhận địa chỉ của dịch vụ đẩy chính thức", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.evil.com/x", "https://172.18.0.1:3000/x", "nonsense"]) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });
});
