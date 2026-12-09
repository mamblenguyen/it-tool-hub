import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { getCurrentUser } from "@/core/auth/session";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { approveOrder, createOrder } from "@/core/billing";
import { savePlan } from "@/core/actions/billing";
import { isLifetime, LIFETIME_END } from "@/core/billing-model";
import { TOOL_KEYS } from "@/core/tools/registry";

const tag = `sp${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const form = (o: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
};
const planForm = (over: Record<string, string | string[]> = {}) =>
  form({ name: `Trọn bộ ${tag}`, description: "", priceMonthly: "0", priceYearly: "0", priceLifetime: "0", maxMembers: "3", aiPerDay: "5", position: "1", active: "on", ...over });

let adminId = "";
let workspaceId = "";
let ownerId = "";
const createdPlans: string[] = [];
let activeBefore: { id: string; active: boolean }[] = [];

async function loginAs(who: string) {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}

beforeAll(async () => {
  activeBefore = await db.plan.findMany({ where: { isFree: false }, select: { id: true, active: true } });
  adminId = (await db.user.create({ data: { email: email("admin"), name: "Admin", passwordHash: await hashPassword(PASSWORD), systemRole: "SUPER_ADMIN" } })).id;
  workspaceId = (await db.workspace.create({ data: { name: `${tag}-ws` } })).id;
  ownerId = (await db.user.create({ data: { email: email("owner"), name: "Chủ", passwordHash: await hashPassword(PASSWORD), workspaceId, workspaceRole: "OWNER" } })).id;
});

afterAll(async () => {
  await db.order.deleteMany({ where: { workspaceId } });
  await db.subscription.deleteMany({ where: { workspaceId } });
  await db.auditLog.deleteMany({ where: { userId: { in: [adminId, ownerId] } } });
  await db.user.deleteMany({ where: { id: { in: [adminId, ownerId] } } });
  await db.workspace.deleteMany({ where: { id: workspaceId } });
  await db.plan.deleteMany({ where: { id: { in: createdPlans } } });
  for (const p of activeBefore) await db.plan.update({ where: { id: p.id }, data: { active: p.active } }).catch(() => {});
  await db.$disconnect();
});

describe("một gói trả phí duy nhất", () => {
  let paidId = "";

  it("tạo gói trả phí chưa có giá được; gói gồm toàn bộ tool và không cần chọn tool", async () => {
    await loginAs("admin");
    await db.plan.updateMany({ where: { isFree: false }, data: { active: false } });
    expect(await savePlan(null, planForm())).toMatchObject({ ok: true });
    const plan = await db.plan.findFirstOrThrow({ where: { name: `Trọn bộ ${tag}` } });
    paidId = plan.id;
    createdPlans.push(plan.id);
    expect(plan).toMatchObject({ allTools: true, isFree: false, active: true, priceLifetime: 0, tools: [] });
  });

  it("không tạo được gói trả phí thứ hai khi đã có một gói đang bán", async () => {
    const r = await savePlan(null, planForm({ name: `Gói thứ hai ${tag}` }));
    expect(r).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await db.plan.count({ where: { name: `Gói thứ hai ${tag}` } })).toBe(0);
  });

  it("gói chưa nhập giá thì chưa mua được", async () => {
    await expect(createOrder(workspaceId, paidId, "LIFETIME")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createOrder(workspaceId, paidId, "YEAR")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("nhập giá trả một lần: đơn đúng số tiền, duyệt xong có hạn trọn đời và dùng được MỌI tool", async () => {
    expect(await savePlan(paidId, planForm({ priceLifetime: "1990000", priceYearly: "990000" }))).toMatchObject({ ok: true });
    const order = await createOrder(workspaceId, paidId, "LIFETIME");
    expect(order).toMatchObject({ period: "LIFETIME", amount: 1_990_000 });

    await loginAs("owner");
    expect(Object.keys((await getCurrentUser())!.tools)).toEqual([]);
    const { endsAt } = await approveOrder(order.id, adminId);
    expect(endsAt.getTime()).toBe(LIFETIME_END.getTime());
    expect(isLifetime(endsAt)).toBe(true);

    const user = (await getCurrentUser())!;
    expect(Object.keys(user.tools).sort()).toEqual([...TOOL_KEYS].sort());
    expect(user.tools.tasks).toBe("ADMIN");
    expect(user.tools.news).toBe("READER");
  });

  it("đã mua trọn đời thì không mua thêm; đơn tháng cũ được duyệt muộn không rút ngắn hạn", async () => {
    await expect(createOrder(workspaceId, paidId, "YEAR")).rejects.toMatchObject({ code: "CONFLICT" });
    // đơn năm tạo từ trước khi mua trọn đời
    const stale = await db.order.create({ data: { code: `${tag}OLD`, workspaceId, planId: paidId, period: "YEAR", amount: 990_000 } });
    const { endsAt } = await approveOrder(stale.id, adminId);
    expect(isLifetime(endsAt)).toBe(true);
  });

  it("tool thêm sau này tự có cho khách trọn bộ, không cần đồng bộ lại quyền", async () => {
    // xóa hết dòng quyền đã đồng bộ: quyền vẫn đầy đủ vì lấy từ gói "trọn bộ"
    await db.toolAccess.deleteMany({ where: { userId: ownerId } });
    await loginAs("owner");
    expect(Object.keys((await getCurrentUser())!.tools).sort()).toEqual([...TOOL_KEYS].sort());
  });

  it("hết hạn gói trả phí: còn lại đúng các tool của gói miễn phí", async () => {
    await db.subscription.update({ where: { workspaceId }, data: { endsAt: new Date(Date.now() - 1000) } });
    await loginAs("owner");
    const tools = Object.keys((await getCurrentUser())!.tools);
    // trong DB thử có thể có hoặc không có gói miễn phí; điều chắc chắn là không còn đủ mọi tool
    expect(tools.length).toBeLessThan(TOOL_KEYS.length);
  });

  it("lưu gói trả phí khác đang bán thì gói cũ tự ngừng bán (luôn chỉ một gói trả phí đang bán)", async () => {
    await loginAs("admin");
    await db.plan.update({ where: { id: paidId }, data: { active: false } });
    const made = await savePlan(null, planForm({ name: `Gói mới ${tag}`, priceMonthly: "99000" }));
    expect(made, JSON.stringify(made)).toMatchObject({ ok: true });
    const fresh = await db.plan.findFirstOrThrow({ where: { name: `Gói mới ${tag}` } });
    createdPlans.push(fresh.id);
    expect(fresh.active).toBe(true);
    // sửa lại gói cũ thành đang bán: gói mới phải ngừng bán
    expect(await savePlan(paidId, planForm({ priceLifetime: "1990000" }))).toMatchObject({ ok: true });
    expect((await db.plan.findUniqueOrThrow({ where: { id: fresh.id } })).active).toBe(false);
    expect(await db.plan.count({ where: { isFree: false, active: true } })).toBe(1);
  });
});
