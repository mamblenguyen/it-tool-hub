import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { TOOL_CATEGORY_LABEL, TOOLS, type ToolSettingField } from "@/core/tools/registry";
import { defaultValue, effectiveMax, parseSetting, resolveSetting, type SettingValue } from "@/core/tools/settings-spec";
import { saveToolSettings } from "@/core/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label, Select } from "@/components/ui/form";

export const metadata = { title: "Cài đặt theo tool" };

function display(field: ToolSettingField, value: SettingValue) {
  if (field.kind === "bool") return value ? "Bật" : "Tắt";
  if (field.kind === "enum") return field.options?.find((o) => o.value === value)?.label ?? String(value);
  if (field.kind === "text") return value === "" ? "(trống)" : String(value);
  return String(value);
}

function Field({ tool, field, stored }: { tool: string; field: ToolSettingField; stored: string }) {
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

export default async function ToolSettingsPage() {
  await requireSuperAdminPage("/admin/tool-settings");

  const rows = await db.toolSetting.findMany({ select: { tool: true, key: true, value: true } });
  const stored = (tool: string, key: string) => rows.find((r) => r.tool === tool && r.key === key)?.value ?? "";

  const groups = (Object.keys(TOOL_CATEGORY_LABEL) as Array<keyof typeof TOOL_CATEGORY_LABEL>).map((category) => ({
    category,
    label: TOOL_CATEGORY_LABEL[category],
    tools: TOOLS.filter((tool) => tool.category === category && tool.settings.length > 0),
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Cài đặt theo tool</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chỉ Super Admin sửa được. Thay đổi có hiệu lực ngay ở lần mở tool tiếp theo, không cần deploy lại. Để trống / chọn &quot;Mặc định&quot; để dùng giá trị
          của biến môi trường cùng tên (nếu có) hoặc mặc định của hệ thống.
        </p>
      </div>

      {groups.filter((group) => group.tools.length > 0).map((group) => (
        <section key={group.category} className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">{group.label}</h2>
          <div className="space-y-5">
            {group.tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <div key={tool.key} className="rounded-xl border bg-card p-5 shadow-xs">
                  <div className="mb-4 flex items-start gap-3">
                    <div className="grid size-10 place-items-center rounded-lg bg-muted text-foreground">
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold">{tool.name}</h3>
                      <p className="text-sm text-muted-foreground">{tool.description}</p>
                    </div>
                  </div>

                  <ActionForm action={saveToolSettings} submitLabel="Lưu cài đặt" className="space-y-4">
                    <input type="hidden" name="tool" value={tool.key} />
                    <div className="grid gap-4 md:grid-cols-2">
                      {tool.settings.map((field) => (
                        <Field key={field.key} tool={tool.key} field={field} stored={stored(tool.key, field.key)} />
                      ))}
                    </div>
                  </ActionForm>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
