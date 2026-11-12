import "server-only";

import { db } from "@/core/db";
import { getToolSettings, type ToolKey } from "@/core/tools/registry";
import { resolveSetting, type SettingValue } from "@/core/tools/settings-spec";

export type ToolConfig = Record<string, SettingValue>;

/**
 * Cài đặt đã kiểm tra của một tool: database (Super Admin sửa ở /admin/tool-settings) → biến môi trường cùng tên → mặc định
 * khai báo trong registry. Gọi ở server (page / action / route) rồi truyền giá trị cần thiết xuống giao diện.
 * Database lỗi thì vẫn trả về env / mặc định để tool không bị hỏng.
 */
export async function getToolConfig(tool: ToolKey): Promise<ToolConfig> {
  const fields = getToolSettings(tool);
  if (fields.length === 0) return {};
  let rows: { key: string; value: string | null }[] = [];
  try {
    rows = await db.toolSetting.findMany({ where: { tool }, select: { key: true, value: true } });
  } catch {
    rows = [];
  }
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(fields.map((f) => [f.key, resolveSetting(f, { db: stored.get(f.key), env: process.env[f.key] })]));
}

export async function getToolSettingsMap(tool: ToolKey) {
  const rows = await db.toolSetting.findMany({ where: { tool }, orderBy: { key: "asc" } });
  return Object.fromEntries(rows.map((row) => [row.key, row.value ?? ""])) as Record<string, string>;
}

export async function setToolSetting(tool: ToolKey, key: string, value: string, secret = false) {
  const trimmed = value.trim();
  if (!trimmed) {
    await db.toolSetting.deleteMany({ where: { tool, key } });
    return;
  }
  await db.toolSetting.upsert({
    where: { tool_key: { tool, key } },
    create: { tool, key, value: trimmed, secret },
    update: { value: trimmed, secret },
  });
}

/** Đọc số / bool / chuỗi từ ToolConfig với kiểu rõ ràng. */
export const configNumber = (config: ToolConfig, key: string) => Number(config[key]);
export const configBool = (config: ToolConfig, key: string) => config[key] === true;
export const configString = (config: ToolConfig, key: string) => String(config[key] ?? "");
