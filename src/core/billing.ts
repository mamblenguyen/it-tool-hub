/** Đăng ký tài khoản miễn phí và thông tin nhận ủng hộ (lưu ở bảng ToolSetting, tool = "billing"). */
import "server-only";
import { db, type Tx } from "@/core/db";
import { customerToolRole } from "@/core/billing-model";
import { TOOL_KEYS } from "@/core/tools/registry";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";

export const BILLING_KEYS = ["BANK_ID", "BANK_ACCOUNT", "BANK_ACCOUNT_NAME", "CONTACT", "SIGNUP_ENABLED", "AI_PER_DAY"] as const;
export type BillingSettings = Record<(typeof BILLING_KEYS)[number], string>;
/** Số ảnh AI mỗi ngày cho một đội: ảnh tạo bằng token của chủ trang nên phải có trần. */
export const DEFAULT_AI_PER_DAY = 10;

export async function getBillingSettings(): Promise<BillingSettings> {
  const rows = await db.toolSetting.findMany({ where: { tool: "billing" }, select: { key: true, value: true } });
  const stored = new Map(rows.map((r) => [r.key, r.value ?? ""]));
  return Object.fromEntries(BILLING_KEYS.map((k) => [k, stored.get(k) ?? (k === "AI_PER_DAY" ? String(DEFAULT_AI_PER_DAY) : "")])) as BillingSettings;
}

export const signupOpen = (s: BillingSettings) => s.SIGNUP_ENABLED === "true";

export async function aiPerDay() {
  const n = Number((await getBillingSettings()).AI_PER_DAY);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_AI_PER_DAY;
}

/**
 * Ghi ToolAccess cho mọi tài khoản của một đội người dùng đăng ký. Quyền thật được tính ở getCurrentUser(); các dòng này
 * để Công việc và Tài liệu API liệt kê được người trong đội.
 */
export async function syncWorkspaceAccess(workspaceId: string, client: Tx | typeof db = db) {
  if (workspaceId === INTERNAL_WORKSPACE_ID) return;
  const users = await client.user.findMany({ where: { workspaceId }, select: { id: true, workspaceRole: true } });
  await client.toolAccess.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  const rows = users.flatMap((u) => TOOL_KEYS.map((tool) => ({ userId: u.id, tool, role: customerToolRole(tool, u.workspaceRole) })));
  if (rows.length) await client.toolAccess.createMany({ data: rows });
}
