import Link from "@/components/link";
import { notFound } from "next/navigation";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { getTool } from "@/core/tools/registry";
import { saveToolSettings } from "@/core/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "../fields";

export const metadata = { title: "Cài đặt tool" };

export default async function OneToolSettingsPage({ params }: { params: Promise<{ tool: string }> }) {
  const { tool: key } = await params;
  await requireSuperAdminPage(`/admin/tool-settings/${key}`);
  const tool = getTool(key);
  if (!tool?.settings?.length) notFound();
  const rows = await db.toolSetting.findMany({ where: { tool: tool.key }, select: { key: true, value: true } });
  const stored = (k: string) => rows.find((r) => r.key === k)?.value ?? "";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/tool-settings" className="text-sm text-primary">← Tất cả tool</Link>
        <h1 className="mt-2 text-2xl font-bold">{tool.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {tool.description} Để trống / chọn &quot;Mặc định&quot; để dùng giá trị của biến môi trường cùng tên (nếu có) hoặc mặc định của hệ thống.
        </p>
      </div>
      <div className="rounded-xl border bg-card p-5 shadow-xs">
        <ActionForm action={saveToolSettings} resetOnSuccess={false} submitLabel="Lưu cài đặt" className="space-y-4">
          <input type="hidden" name="tool" value={tool.key} />
          <div className="grid gap-4 md:grid-cols-2">
            {tool.settings.map((field) => <Field key={field.key} tool={tool.key} field={field} stored={stored(field.key)} />)}
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
