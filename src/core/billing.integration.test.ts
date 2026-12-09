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
import { approveOrder, createOrder } from "@/core/billing";
import { addMember, register, updateOwnOrder } from "@/core/actions/billing";
import { setToolAccess } from "@/core/actions/admin";
import { syncWorkspaceAccess } from "@/core/billing";
import { dispatchReminders } from "@/modules/reminders/dispatch";
import { isPushEndpoint } from "@/modules/reminders/push";
import { addReminder, deleteReminder } from "@/modules/reminders/actions";
import { addPeriod } from "@/core/billing-model";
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

let planId = "";
const workspaces: Record<"a" | "b", string> = { a: "", b: "" };
const users: Record<"a" | "b", string> = { a: "", b: "" };

beforeAll(async () => {
  planId = (await db.plan.create({ data: { name: `Plan ${tag}`, priceMonthly: 100_000, tools: ["tasks", "docs", "news"], maxMembers: 2 } })).id;
  for (const k of ["a", "b"] as const) {
    workspaces[k] = (await db.workspace.create({ data: { name: `${tag}-${k}` } })).id;
    users[k] = (await db.user.create({ data: { email: email(k), name: `Khách ${k}`, passwordHash: await hashPassword(PASSWORD), workspaceId: workspaces[k], workspaceRole: "OWNER" } })).id;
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
  await db.order.deleteMany({ where: { planId } });
  await db.plan.deleteMany({ where: { id: planId } });
  await db.$disconnect();
});

describe("gói dịch vụ", () => {
  it("cộng kỳ hạn theo tháng / năm, không tràn sang tháng sau", () => {
    expect(addPeriod(new Date("2027-01-31T00:00:00Z"), "MONTH").toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addPeriod(new Date("2028-02-29T00:00:00Z"), "YEAR").toISOString().slice(0, 10)).toBe("2029-02-28");
    expect(addPeriod(new Date("2027-01-31T00:00:00Z"), "LIFETIME").getUTCFullYear()).toBe(9999);
  });

  it("chưa duyệt thì không có tool; duyệt một lần mới có quyền; duyệt lại bị từ chối", async () => {
    const order = await createOrder(workspaces.a, planId, "MONTH");
    await loginAs("a");
    expect((await getCurrentUser())?.tools).toEqual({});

    const { endsAt } = await approveOrder(order.id, users.a);
    expect((await getCurrentUser())?.tools).toEqual({ tasks: "ADMIN", docs: "ADMIN", news: "READER" });
    await expect(approveOrder(order.id, users.a)).rejects.toThrow();

    const renewal = await createOrder(workspaces.a, planId, "MONTH");
    const second = await approveOrder(renewal.id, users.a);
    expect(second.endsAt.getTime()).toBe(addPeriod(endsAt, "MONTH").getTime());
  });

  it("hết hạn thì khóa tool, tài khoản vẫn đăng nhập được", async () => {
    await db.subscription.update({ where: { workspaceId: workspaces.a }, data: { endsAt: new Date(Date.now() - 1000) } });
    await loginAs("a");
    const user = await getCurrentUser();
    expect(user?.id).toBe(users.a);
    expect(user?.tools).toEqual({});
    await db.subscription.update({ where: { workspaceId: workspaces.a }, data: { endsAt: new Date(Date.now() + 86_400_000) } });
  });
});

describe("hai khách không thấy dữ liệu của nhau", () => {
  let projectA = "";
  let taskA = "";
  let spaceA = "";

  beforeAll(async () => {
    const order = await createOrder(workspaces.b, planId, "MONTH");
    await approveOrder(order.id, users.b);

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

describe("khách tự đăng ký", () => {
  const settings = [["BANK_ID", "VCB"], ["BANK_ACCOUNT", "0123456789"], ["SIGNUP_ENABLED", "true"], ["TRIAL_DAYS", "0"]] as const;
  const signup = () => register(null, form({ name: "Khách mới", company: "", phone: "0901234567", email: email("new"), password: PASSWORD, planId, period: "MONTH", accept: "on" }));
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

  it("đăng ký → báo đã chuyển khoản → duyệt → thêm thành viên đúng giới hạn gói", async () => {
    for (const [key, value] of settings) await db.toolSetting.create({ data: { tool: "billing", key, value } });
    jar.clear();
    await resetRateLimits();
    await expect(signup()).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/billing" });
    const owner = (await getCurrentUser())!;
    created = owner.workspaceId;
    expect(owner).toMatchObject({ isCustomer: true, workspaceRole: "OWNER", systemRole: "USER", tools: {} });

    const order = await db.order.findFirstOrThrow({ where: { workspaceId: created } });
    expect(order).toMatchObject({ amount: 100_000, status: "PENDING" });
    expect((await updateOwnOrder(order.id, "claim")).ok).toBe(true);
    // khách không tự cấp quyền được cho mình
    expect((await setToolAccess(owner.id, "voice", "USER")).ok).toBe(false);
    await approveOrder(order.id, users.a);

    const member = (n: string) => addMember(form({ name: n, email: email(n), password: PASSWORD }));
    expect((await member("m1")).ok).toBe(true);
    expect((await member("m2")).ok).toBe(false); // gói chỉ có 2 tài khoản
    const m1 = await db.user.findUniqueOrThrow({ where: { email: email("m1") }, include: { toolAccess: true } });
    expect(m1.workspaceId).toBe(created);
    expect(Object.fromEntries(m1.toolAccess.map((a) => [a.tool, a.role]))).toEqual({ tasks: "MEMBER", docs: "EDITOR", news: "READER" });
  });
});

describe("dùng thử, gói miễn phí và nhắc việc", () => {
  let freeId = "";
  let trialWs = "";

  afterAll(async () => {
    await db.toolSetting.deleteMany({ where: { tool: "billing" } });
    if (trialWs) {
      await db.auditLog.deleteMany({ where: { user: { workspaceId: trialWs } } });
      await db.user.deleteMany({ where: { workspaceId: trialWs } });
      await db.workspace.delete({ where: { id: trialWs } });
    }
    await db.plan.deleteMany({ where: { id: freeId } });
  });

  it("đăng ký gói trả phí là được dùng thử ngay; hết hạn còn lại tool miễn phí", async () => {
    freeId = (await db.plan.create({ data: { name: `Free ${tag}`, tools: ["reminders", "news"], isFree: true } })).id;
    for (const [key, value] of [["BANK_ID", "VCB"], ["BANK_ACCOUNT", "0123456789"], ["SIGNUP_ENABLED", "true"]]) await db.toolSetting.create({ data: { tool: "billing", key, value } });
    jar.clear();
    await resetRateLimits();
    const phone = `09${Date.now().toString().slice(-8)}`;
    await expect(register(null, form({ name: "Thử", company: "", phone, email: email("trial"), password: PASSWORD, planId, period: "MONTH", accept: "on" }))).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/" });
    const user = (await getCurrentUser())!;
    trialWs = user.workspaceId;
    expect(Object.keys(user.tools).sort()).toEqual(["docs", "news", "reminders", "tasks"]);
    expect(await db.order.count({ where: { workspaceId: trialWs } })).toBe(0);
    const sub = await db.subscription.findUniqueOrThrow({ where: { workspaceId: trialWs } });
    expect(sub.trial).toBe(true);
    expect(Math.round((sub.endsAt.getTime() - sub.startsAt.getTime()) / 86_400_000)).toBe(7);

    await db.subscription.update({ where: { workspaceId: trialWs }, data: { endsAt: new Date(Date.now() - 1000) } });
    expect(Object.keys((await getCurrentUser())!.tools).sort()).toEqual(["news", "reminders"]);
  });

  it("lời nhắc gửi đúng một lần rồi chuyển sang kỳ sau; không xóa được của người khác", async () => {
    await syncWorkspaceAccess(trialWs);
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
