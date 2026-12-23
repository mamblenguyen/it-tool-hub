/** Quy tắc thuần cho tài khoản người dùng đăng ký (dùng được ở client lẫn server). */
import { TOOLS, topRole, type ToolKey } from "./tools/registry";
import type { WorkspaceRole } from "./workspace";

export const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

/** Số tài khoản tối đa trong một đội (tính cả chủ). */
export const FREE_MAX_MEMBERS = 10;

/**
 * Vai trò của tài khoản đăng ký trong một tool. Chủ không gian có vai trò cao nhất TRONG không gian của mình.
 * Bản tin và bài Nghe & điền từ là nội dung dùng chung của cả nền tảng nên chỉ được đọc / chơi.
 */
export function customerToolRole(tool: ToolKey, role: WorkspaceRole): string {
  if (tool === "news") return "READER";
  if (tool === "listen-fill") return "PLAYER";
  if (tool === "tasks") return role === "OWNER" ? "ADMIN" : "MEMBER";
  if (tool === "docs") return role === "OWNER" ? "ADMIN" : "EDITOR";
  return topRole(tool);
}

export const isToolKey = (key: string): key is ToolKey => TOOLS.some((t) => t.key === key);
