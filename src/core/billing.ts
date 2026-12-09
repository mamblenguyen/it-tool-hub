import "server-only";
import { randomBytes } from "node:crypto";
import { db, type Tx } from "@/core/db";
import { AppError } from "@/core/errors";
import { addPeriod, customerToolRole, isLifetime, planTools, priceFor, type BillingPeriod } from "@/core/billing-model";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";

/* ---------- Cài đặt thanh toán (lưu ở bảng ToolSetting, tool = "billing") ---------- */

export const BILLING_KEYS = ["BANK_ID", "BANK_ACCOUNT", "BANK_ACCOUNT_NAME", "CONTACT", "SIGNUP_ENABLED", "TRIAL_DAYS"] as const;
export const DEFAULT_TRIAL_DAYS = 7;
export type BillingSettings = Record<(typeof BILLING_KEYS)[number], string>;

export async function getBillingSettings(): Promise<BillingSettings> {
  const rows = await db.toolSetting.findMany({ where: { tool: "billing" }, select: { key: true, value: true } });
  const stored = new Map(rows.map((r) => [r.key, r.value ?? ""]));
  return Object.fromEntries(BILLING_KEYS.map((k) => [k, stored.get(k) ?? (k === "TRIAL_DAYS" ? String(DEFAULT_TRIAL_DAYS) : "")])) as BillingSettings;
}

/** Đăng ký công khai chỉ mở khi admin bật VÀ đã nhập tài khoản nhận tiền. */
export const signupOpen = (s: BillingSettings) => s.SIGNUP_ENABLED === "true" && !!s.BANK_ID && !!s.BANK_ACCOUNT;

/** Mã QR VietQR (img.vietqr.io) điền sẵn số tiền và nội dung chuyển khoản. */
export function vietQrUrl(s: BillingSettings, amount: number, code: string): string | null {
  if (!s.BANK_ID || !s.BANK_ACCOUNT) return null;
  const query = new URLSearchParams({ amount: String(amount), addInfo: code, accountName: s.BANK_ACCOUNT_NAME });
  return `https://img.vietqr.io/image/${encodeURIComponent(s.BANK_ID)}-${encodeURIComponent(s.BANK_ACCOUNT)}-compact2.png?${query}`;
}

/* ---------- Quyền dùng tool theo gói ---------- */

export const freePlan = (client: Tx | typeof db = db) => client.plan.findFirst({ where: { isFree: true, active: true } });

/** Số ảnh AI / ngày của một không gian khách: theo gói còn hạn, không thì theo gói miễn phí. */
export async function aiPerDay(workspaceId: string) {
  const sub = await db.subscription.findUnique({ where: { workspaceId }, include: { plan: { select: { aiPerDay: true } } } });
  if (sub && sub.endsAt > new Date()) return sub.plan.aiPerDay;
  return (await freePlan())?.aiPerDay ?? 0;
}

/** Gọi lại cho mọi khách khi gói miễn phí thay đổi. */
export async function syncAllCustomers() {
  const all = await db.workspace.findMany({ where: { kind: "CUSTOMER" }, select: { id: true } });
  for (const w of all) await syncWorkspaceAccess(w.id);
}

/**
 * Ghi lại ToolAccess của mọi tài khoản trong một không gian khách: tool của gói đang mua / dùng thử cộng tool của gói
 * miễn phí. Hết hạn không cần chạy lại: getCurrentUser() chỉ giữ tool miễn phí khi thuê bao đã quá hạn.
 */
export async function syncWorkspaceAccess(workspaceId: string, client: Tx | typeof db = db) {
  if (workspaceId === INTERNAL_WORKSPACE_ID) return;
  const [subscription, users, free] = await Promise.all([
    client.subscription.findUnique({ where: { workspaceId }, include: { plan: { select: { tools: true, allTools: true } } } }),
    client.user.findMany({ where: { workspaceId }, select: { id: true, workspaceRole: true } }),
    freePlan(client),
  ]);
  const tools = [...new Set([...(subscription ? planTools(subscription.plan) : []), ...planTools(free ?? { allTools: false, tools: [] })])];
  await client.toolAccess.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  const rows = users.flatMap((u) => tools.map((tool) => ({ userId: u.id, tool, role: customerToolRole(tool, u.workspaceRole) })));
  if (rows.length) await client.toolAccess.createMany({ data: rows });
}

/* ---------- Đơn hàng ---------- */

function orderCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // không có 0/O, 1/I/L
  return `HUB${Array.from(randomBytes(7), (b) => alphabet[b % alphabet.length]).join("")}`;
}

/** Tạo đơn mới. Mỗi không gian chỉ có một đơn đang mở: đơn chưa chuyển khoản cũ bị hủy. */
export async function createOrder(workspaceId: string, planId: string, period: BillingPeriod, client: Tx | typeof db = db) {
  if (workspaceId === INTERNAL_WORKSPACE_ID) throw new AppError("CONFLICT", "Không gian nội bộ không cần mua gói");
  const plan = await client.plan.findFirst({ where: { id: planId, active: true } });
  if (!plan) throw new AppError("VALIDATION", "Gói không tồn tại hoặc đã ngừng bán", { planId: "Không hợp lệ" });
  const amount = priceFor(plan, period);
  if (amount <= 0) throw new AppError("VALIDATION", "Gói này không bán theo kỳ đã chọn", { period: "Không hợp lệ" });
  const current = await client.subscription.findUnique({ where: { workspaceId } });
  if (current && current.planId === plan.id && isLifetime(current.endsAt)) throw new AppError("CONFLICT", "Bạn đã mua trọn đời, không cần mua thêm.");
  if (await client.order.count({ where: { workspaceId, status: "CLAIMED" } })) {
    throw new AppError("CONFLICT", "Bạn đang có một đơn chờ duyệt. Vui lòng đợi hoặc liên hệ quản trị viên.");
  }
  const members = await client.user.count({ where: { workspaceId, active: true } });
  if (members > plan.maxMembers) {
    throw new AppError("CONFLICT", `Gói ${plan.name} chỉ có ${plan.maxMembers} tài khoản, không gian của bạn đang có ${members}. Hãy khóa bớt thành viên trước.`);
  }
  await client.order.updateMany({ where: { workspaceId, status: "PENDING" }, data: { status: "CANCELLED" } });
  return client.order.create({ data: { code: orderCode(), workspaceId, planId, period, amount } });
}

/**
 * Duyệt đơn đã nhận tiền. Cùng gói và còn hạn thì cộng thêm vào hạn cũ; đổi gói hoặc đã hết hạn thì tính từ bây giờ.
 */
export async function approveOrder(orderId: string, adminId: string) {
  return db.$transaction(async (tx) => {
    // updateMany with a status condition: two admins clicking "Duyệt" cannot add the period twice
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ["PENDING", "CLAIMED"] } },
      data: { status: "APPROVED", decidedById: adminId, decidedAt: new Date() },
    });
    if (!claimed.count) throw new AppError("CONFLICT", "Đơn này đã được xử lý");
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const now = new Date();
    const current = await tx.subscription.findUnique({ where: { workspaceId: order.workspaceId } });
    const extend = !!current && current.planId === order.planId && current.endsAt > now;
    const startsAt = extend ? current.startsAt : now;
    // đã trọn đời mà còn đơn tháng / năm cũ được duyệt: giữ trọn đời, không rút ngắn
    const endsAt = extend && isLifetime(current.endsAt) ? current.endsAt : addPeriod(extend ? current.endsAt : now, order.period);
    await tx.subscription.upsert({
      where: { workspaceId: order.workspaceId },
      create: { workspaceId: order.workspaceId, planId: order.planId, startsAt, endsAt },
      update: { planId: order.planId, startsAt, endsAt, trial: false },
    });
    await syncWorkspaceAccess(order.workspaceId, tx);
    return { order, endsAt };
  });
}
