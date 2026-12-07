import type { ToolSettingField } from "@/core/tools/registry";
import { defaultValue, effectiveMax, parseSetting, resolveSetting, type SettingValue } from "@/core/tools/settings-spec";
import { Input, Label, Select } from "@/components/ui/form";

function display(field: ToolSettingField, value: SettingValue) {
  if (field.kind === "bool") return value ? "Bật" : "Tắt";
  if (field.kind === "enum") return field.options?.find((o) => o.value === value)?.label ?? String(value);
  if (field.kind === "text") return value === "" ? "(trống)" : String(value);
  return String(value);
}

export function Field({ tool, field, stored }: { tool: string; field: ToolSettingField; stored: string }) {
  const id = `setting:${tool}:${field.key}`;
  const name = `setting:${field.key}`;
  if (field.secret) return <SecretField id={id} name={name} field={field} hasStored={stored !== ""} />;
  const envRaw = process.env[field.key];
  const effective = resolveSetting(field, { db: stored, env: envRaw });
  const fromDb = stored !== "" && "value" in parseSetting(field, stored);
  const source = fromDb ? "đã lưu ở đây" : envRaw?.trim() ? "biến môi trường" : "mặc định";
  const max = effectiveMax(field);
  const fallback = display(field, defaultValue(field));

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{field.label}</Label>
      {field.kind === "bool" || field.kind === "enum" ? (
        <Select id={id} name={name} defaultValue={stored}>
          <option value="">Mặc định ({fallback})</option>
          {(field.kind === "bool" ? [{ value: "true", label: "Bật" }, { value: "false", label: "Tắt" }] : field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      ) : field.kind === "int" ? (
        <Input id={id} name={name} type="number" inputMode="numeric" min={field.min} max={max} step={1} defaultValue={stored} placeholder={`Mặc định: ${fallback}`} />
      ) : (
        <Input id={id} name={name} type="text" defaultValue={stored} placeholder={field.placeholder ?? `Mặc định: ${fallback}`} />
      )}
      <p className="text-xs text-muted-foreground">
        {field.description ? `${field.description} ` : ""}
        {field.kind === "int" && `Khoảng ${field.min ?? "…"}–${max ?? "…"}. `}
        Đang dùng: <b className="text-foreground">{display(field, effective)}</b> ({source}).
      </p>
    </div>
  );
}

/** Ô bí mật (API token): không đưa giá trị đã lưu vào HTML, chỉ báo đã đặt hay chưa. */
function SecretField({ id, name, field, hasStored }: { id: string; name: string; field: ToolSettingField; hasStored: boolean }) {
  const fromEnv = !!process.env[field.key]?.trim();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{field.label}</Label>
      <Input id={id} name={name} type="password" autoComplete="new-password" spellCheck={false} placeholder={hasStored ? "Đã lưu (ẩn) — để trống để giữ nguyên" : field.placeholder ?? "Chưa đặt"} />
      {hasStored && (
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" name={`clear:${field.key}`} className="size-3.5" /> Xoá giá trị đã lưu
        </label>
      )}
      <p className="text-xs text-muted-foreground">
        {field.description ? `${field.description} ` : ""}
        Trạng thái: <b className="text-foreground">{hasStored ? "đã lưu ở đây (ẩn)" : fromEnv ? "lấy từ biến môi trường" : "chưa đặt"}</b>.
      </p>
    </div>
  );
}
