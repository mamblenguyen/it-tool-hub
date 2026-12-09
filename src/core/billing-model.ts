/** Quy tắc thuần của việc bán gói (không đụng database, dùng được ở client lẫn server). */
import { TOOLS, TOOL_KEYS, topRole, type ToolKey } from "./tools/registry";
import type { WorkspaceRole } from "./workspace";

export type BillingPeriod = "MONTH" | "YEAR" | "LIFETIME";
export type OrderStatus = "PENDING" | "CLAIMED" | "APPROVED" | "REJECTED" | "CANCELLED";

export const PERIOD_LABEL: Record<BillingPeriod, string> = { MONTH: "1 tháng", YEAR: "1 năm", LIFETIME: "Trả một lần, dùng trọn đời" };
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Chờ chuyển khoản",
  CLAIMED: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  CANCELLED: "Đã hủy",
};
export const ORDER_STATUS_TONE = { PENDING: "amber", CLAIMED: "blue", APPROVED: "green", REJECTED: "red", CANCELLED: "muted" } as const;

export const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

type Prices = { priceMonthly: number; priceYearly: number; priceLifetime: number };

export const priceFor = (plan: Prices, period: BillingPeriod) => (period === "LIFETIME" ? plan.priceLifetime : period === "YEAR" ? plan.priceYearly : plan.priceMonthly);

/** Các cách mua đang bán của một gói (giá > 0), theo thứ tự hiển thị. */
export function salePeriods(plan: Prices): { period: BillingPeriod; price: number }[] {
  return (["LIFETIME", "YEAR", "MONTH"] as const).map((period) => ({ period, price: priceFor(plan, period) })).filter((o) => o.price > 0);
}

/** Hạn của thuê bao trọn đời: đặt xa tới năm 9999 để mọi chỗ kiểm tra "còn hạn" vẫn đúng mà không cần ngoại lệ. */
export const LIFETIME_END = new Date("9999-12-31T00:00:00.000Z");
export const isLifetime = (endsAt: Date) => endsAt.getUTCFullYear() >= 9000;

/** Hạn mới khi mua `period` từ ngày `from` (đã tính nối tiếp nếu gia hạn). Thêm 1 tháng / 1 năm có kẹp ngày cuối tháng (31/01 + 1 tháng = 28/02). */
export function addPeriod(from: Date, period: BillingPeriod): Date {
  if (period === "LIFETIME") return new Date(LIFETIME_END.getTime());
  const months = period === "YEAR" ? 12 : 1;
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Tool của một gói: gói "Trọn bộ" gồm mọi tool trong registry (cả tool thêm sau này). */
export function planTools(plan: { allTools: boolean; tools: readonly string[] }): ToolKey[] {
  return plan.allTools ? [...TOOL_KEYS] : plan.tools.filter(isToolKey);
}

/** Tóm tắt giá để hiện ra: "1.990.000 ₫ trả một lần" hoặc "99.000 ₫ / tháng · 990.000 ₫ / năm"; null nếu chưa bán. */
export function priceSummary(plan: Prices): string | null {
  const parts = salePeriods(plan).map((o) => `${formatVnd(o.price)}${o.period === "LIFETIME" ? " trả một lần" : o.period === "YEAR" ? " / năm" : " / tháng"}`);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * Vai trò của tài khoản khách trong một tool của gói. Chủ không gian có vai trò cao nhất TRONG không gian của mình.
 * Bản tin và bài Nghe & điền từ là nội dung dùng chung của cả nền tảng nên khách chỉ được đọc / chơi.
 */
export function customerToolRole(tool: ToolKey, role: WorkspaceRole): string {
  if (tool === "news") return "READER";
  if (tool === "listen-fill") return "PLAYER";
  if (tool === "tasks") return role === "OWNER" ? "ADMIN" : "MEMBER";
  if (tool === "docs") return role === "OWNER" ? "ADMIN" : "EDITOR";
  return topRole(tool);
}

export const isToolKey = (key: string): key is ToolKey => TOOLS.some((t) => t.key === key);
