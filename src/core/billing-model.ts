/** Quy tắc thuần của việc bán gói (không đụng database, dùng được ở client lẫn server). */
import { TOOLS, topRole, type ToolKey } from "./tools/registry";
import type { WorkspaceRole } from "./workspace";

export type BillingPeriod = "MONTH" | "YEAR";
export type OrderStatus = "PENDING" | "CLAIMED" | "APPROVED" | "REJECTED" | "CANCELLED";

export const PERIOD_LABEL: Record<BillingPeriod, string> = { MONTH: "1 tháng", YEAR: "1 năm" };
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Chờ chuyển khoản",
  CLAIMED: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  CANCELLED: "Đã hủy",
};
export const ORDER_STATUS_TONE = { PENDING: "amber", CLAIMED: "blue", APPROVED: "green", REJECTED: "red", CANCELLED: "muted" } as const;

export const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export const priceFor = (plan: { priceMonthly: number; priceYearly: number }, period: BillingPeriod) => (period === "YEAR" ? plan.priceYearly : plan.priceMonthly);

/** Adds one month / year, clamping to the last day when the target month is shorter (31/01 + 1 tháng = 28/02). */
export function addPeriod(from: Date, period: BillingPeriod): Date {
  const months = period === "YEAR" ? 12 : 1;
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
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
