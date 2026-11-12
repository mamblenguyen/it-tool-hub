import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { TOOL_CATEGORY_LABEL, TOOLS } from "@/core/tools/registry";
import { saveToolSettings } from "@/core/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label } from "@/components/ui/form";

export const metadata = { title: "Cài đặt theo tool" };

export default async function ToolSettingsPage() {
  await requireSuperAdminPage("/admin/tool-settings");

  const groups = await Promise.all(
    (Object.keys(TOOL_CATEGORY_LABEL) as Array<keyof typeof TOOL_CATEGORY_LABEL>).map(async (category) => {
      const toolList = TOOLS.filter((tool) => tool.category === category && tool.settings && tool.settings.length > 0);
      const tools = await Promise.all(
        toolList.map(async (toolDef) => {
          const rows = await db.toolSetting.findMany({
            where: { tool: toolDef.key },
            orderBy: { key: "asc" },
          });
          return {
            key: toolDef.key,
            name: toolDef.name,
            description: toolDef.description,
            icon: toolDef.icon,
            settings: toolDef.settings ?? [],
            values: Object.fromEntries(rows.map((row) => [row.key, row.value ?? ""])),
          };
        }),
      );
      return { category, label: TOOL_CATEGORY_LABEL[category], tools };
    }),
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Cài đặt theo tool</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chỉ Super Admin mới có quyền nhập và sửa thông tin cấu hình của từng công cụ. Các giá trị nhạy cảm được lưu an toàn trong database của Hub.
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
                      {tool.settings.map((field) => {
                        const value = tool.values[field.key] ?? "";
                        return (
                          <div key={field.key} className="space-y-2">
                            <Label htmlFor={`setting:${tool.key}:${field.key}`}>{field.label}</Label>
                            {field.type === "url" ? (
                              <Input id={`setting:${tool.key}:${field.key}`} name={`setting:${field.key}`} type="url" defaultValue={value} placeholder={field.placeholder} />
                            ) : field.type === "password" ? (
                              <Input id={`setting:${tool.key}:${field.key}`} name={`setting:${field.key}`} type="password" defaultValue={value} placeholder={field.placeholder} autoComplete="off" />
                            ) : (
                              <Input id={`setting:${tool.key}:${field.key}`} name={`setting:${field.key}`} type="text" defaultValue={value} placeholder={field.placeholder} />
                            )}
                            {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}
                          </div>
                        );
                      })}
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
