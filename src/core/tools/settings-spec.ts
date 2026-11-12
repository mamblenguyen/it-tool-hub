// Kiểm tra / chuyển kiểu giá trị cài đặt của tool (thuần, dùng chung cho server action lưu cài đặt và getToolConfig).
import type { ToolSettingField } from "./registry";

export type SettingValue = string | number | boolean;

/** Giới hạn trên thực tế: trên Vercel dùng `vercelMax` (request tối đa ~4.5MB) nếu có. */
export function effectiveMax(field: ToolSettingField, onVercel = !!process.env.VERCEL): number | undefined {
  return onVercel && field.vercelMax !== undefined ? field.vercelMax : field.max;
}

/** Giá trị hợp lệ đã chuyển kiểu, hoặc `{ error }` với thông báo tiếng Việt. Chuỗi rỗng = "không đặt". */
export function parseSetting(field: ToolSettingField, raw: string, onVercel = !!process.env.VERCEL): { value: SettingValue } | { error: string } {
  const value = raw.trim();
  switch (field.kind) {
    case "text":
      return { value };
    case "bool":
      if (/^(true|1|yes|on|bật)$/i.test(value)) return { value: true };
      if (/^(false|0|no|off|tắt)$/i.test(value)) return { value: false };
      return { error: `"${field.label}" phải là bật hoặc tắt.` };
    case "int": {
      const max = effectiveMax(field, onVercel);
      if (!/^-?\d+$/.test(value)) return { error: `"${field.label}" phải là số nguyên.` };
      const n = Number(value);
      if (field.min !== undefined && n < field.min) return { error: `"${field.label}" tối thiểu là ${field.min}.` };
      if (max !== undefined && n > max) return { error: `"${field.label}" tối đa là ${max}${onVercel && field.vercelMax !== undefined ? " khi chạy trên Vercel" : ""}.` };
      return { value: n };
    }
    case "enum":
      if (field.options?.some((o) => o.value === value)) return { value };
      return { error: `"${field.label}" không hợp lệ.` };
  }
}

/** Giá trị mặc định của field (luôn hợp lệ; nếu `default` vượt giới hạn Vercel thì kẹp lại). */
export function defaultValue(field: ToolSettingField, onVercel = !!process.env.VERCEL): SettingValue {
  const parsed = parseSetting(field, field.default, onVercel);
  if ("value" in parsed) return parsed.value;
  if (field.kind === "int") return effectiveMax(field, onVercel) ?? field.min ?? 0;
  return field.kind === "bool" ? false : field.default;
}

/** Chọn giá trị theo thứ tự database → biến môi trường → mặc định; giá trị sai được bỏ qua (không làm hỏng tool). */
export function resolveSetting(field: ToolSettingField, sources: { db?: string | null; env?: string }, onVercel = !!process.env.VERCEL): SettingValue {
  for (const raw of [sources.db, sources.env]) {
    if (raw === undefined || raw === null || raw.trim() === "") continue;
    const parsed = parseSetting(field, raw, onVercel);
    if ("value" in parsed) return parsed.value;
  }
  return defaultValue(field, onVercel);
}
