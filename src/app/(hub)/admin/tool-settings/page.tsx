import Link from "@/components/link";
import { ChevronRight } from "lucide-react";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { TOOL_CATEGORY_LABEL, TOOLS, type ToolCategory } from "@/core/tools/registry";

export const metadata = { title: "Cài đặt theo tool" };

export default async function ToolSettingsPage() {
  await requireSuperAdminPage("/admin/tool-settings");
  const rows = await db.toolSetting.groupBy({ by: ["tool"], _count: { _all: true } });
  const saved = new Map(rows.map((r) => [r.tool, r._count._all]));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Cài đặt theo tool</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chọn một tool để chỉnh. Thay đổi có hiệu lực ngay, áp dụng cho cả tài khoản nội bộ và khách hàng.</p>
      </div>
      {(Object.keys(TOOL_CATEGORY_LABEL) as ToolCategory[]).map((category) => {
        const tools = TOOLS.filter((t) => t.category === category && t.settings.length > 0);
        if (!tools.length) return null;
        return (
          <section key={category} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">{TOOL_CATEGORY_LABEL[category]}</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {tools.map((tool) => (
                <li key={tool.key}>
                  <Link href={`/admin/tool-settings/${tool.key}`} className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs hover:bg-muted">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted"><tool.icon className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{tool.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {tool.settings.length} cài đặt{saved.get(tool.key) ? ` · ${saved.get(tool.key)} đã đổi` : " · đang dùng mặc định"}
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
