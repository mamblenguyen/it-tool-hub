import Link from "@/components/link";
import { db } from "@/core/db";
import { requireStaff } from "@/modules/docs/admin";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Nhật ký hoạt động" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string; action?: string }> }) {
  const user = await requireStaff("audit:read");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 40;
  // Only the Docs tool's own activity; the Hub-wide log is at /admin/audit (Super Admin)
  const where = { tool: "docs", user: { workspaceId: user.workspaceId }, ...(sp.action ? { action: { startsWith: sp.action.slice(0, 40) } } : {}) };
  const [items, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, include: { user: { select: { name: true } } } }),
    db.auditLog.count({ where }),
  ]);
  const qs = (p: number) => new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), page: String(p) }).toString();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Nhật ký hoạt động</h1>
      <form className="flex gap-2">
        <input name="action" defaultValue={sp.action} placeholder="Lọc theo hành động, ví dụ document." className="h-9 w-72 rounded-md border bg-card px-3 text-sm" />
        <button className="h-9 cursor-pointer rounded-md border px-3 text-sm">Lọc</button>
      </form>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Thời gian</th><th className="p-3">Người dùng</th><th className="p-3">Hành động</th><th className="p-3">Đối tượng</th><th className="p-3">IP</th></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t align-top">
                <td className="whitespace-nowrap p-3 text-muted-foreground">{formatDate(a.createdAt)}</td>
                <td className="p-3">{a.user?.name ?? "—"}</td>
                <td className="p-3"><code>{a.action}</code></td>
                <td className="p-3 text-muted-foreground">{a.entityType}{a.entityId ? ` · ${a.entityId.slice(0, 8)}` : ""}</td>
                <td className="p-3 text-muted-foreground">{a.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-3 text-sm">
        {page > 1 && <Link className="text-primary" href={`?${qs(page - 1)}`}>← Trước</Link>}
        {page * size < total && <Link className="text-primary" href={`?${qs(page + 1)}`}>Sau →</Link>}
        <span className="text-muted-foreground">{total} bản ghi</span>
      </div>
    </div>
  );
}
