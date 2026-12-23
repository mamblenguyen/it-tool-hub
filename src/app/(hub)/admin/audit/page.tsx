import Link from "@/components/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { TOOLS, getTool } from "@/core/tools/registry";
import { formatDate } from "@/core/utils";
import { Badge, Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Nhật ký hoạt động" };

const HUB_ACTIONS: Record<string, string> = {
  "auth.login": "Đăng nhập",
  "auth.login_failed": "Đăng nhập thất bại",
  "auth.password_changed": "Đổi mật khẩu",
  "user.create": "Tạo tài khoản",
  "user.update": "Sửa tài khoản",
  "user.reset_password": "Đặt lại mật khẩu",
  "access.grant": "Cấp quyền công cụ",
  "access.revoke": "Thu hồi quyền công cụ",
  "session.revoke_all": "Đăng xuất mọi thiết bị",
  "session.revoke_others": "Đăng xuất thiết bị khác",
  "billing.register": "Khách đăng ký",
  "billing.order": "Tạo đơn hàng",
  "billing.claim": "Khách báo đã chuyển khoản",
  "billing.cancel": "Khách hủy đơn",
  "billing.approve": "Duyệt đơn hàng",
  "billing.reject": "Từ chối đơn hàng",
  "billing.set_end": "Đổi hạn thuê bao",
  "billing.plan_save": "Lưu gói dịch vụ",
  "billing.plan_delete": "Xóa gói dịch vụ",
  "billing.settings": "Cài đặt ủng hộ & đăng ký",
  "team.add": "Thêm thành viên",
  "team.set_active": "Khóa / mở thành viên",
  "team.reset_password": "Đặt lại mật khẩu thành viên",
};

export default async function HubAuditPage({ searchParams }: { searchParams: Promise<{ page?: string; action?: string; tool?: string }> }) {
  await requireSuperAdminPage("/admin/audit");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 50;
  const tool = sp.tool && (sp.tool === "hub" || getTool(sp.tool)) ? sp.tool : "";
  const where = {
    ...(tool ? { tool } : {}),
    ...(sp.action ? { action: { startsWith: sp.action.slice(0, 40) } } : {}),
  };
  const [items, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, include: { user: { select: { name: true, email: true } } } }),
    db.auditLog.count({ where }),
  ]);
  const qs = (p: number) => new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), ...(tool ? { tool } : {}), page: String(p) }).toString();
  const toolName = (k: string) => (k === "hub" ? "Hub" : getTool(k)?.name ?? k);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Nhật ký hoạt động</h1>
        <p className="mt-1 text-sm text-muted-foreground">Mọi đăng nhập, thay đổi tài khoản, phân quyền và thao tác trong các công cụ.</p>
      </div>
      <form className="flex flex-wrap gap-2">
        <Select name="tool" defaultValue={tool} className="w-44" aria-label="Công cụ">
          <option value="">Mọi nguồn</option>
          <option value="hub">Hub (tài khoản, quyền)</option>
          {TOOLS.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
        </Select>
        <Input name="action" defaultValue={sp.action} placeholder="Mã hành động, ví dụ auth. hoặc task." className="w-72" />
        <Button type="submit" variant="outline">Lọc</Button>
      </form>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Thời gian</th><th className="p-3">Nguồn</th><th className="p-3">Người dùng</th><th className="p-3">Hành động</th><th className="p-3">Đối tượng</th><th className="p-3">IP</th></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t align-top">
                <td className="whitespace-nowrap p-3 text-muted-foreground">{formatDate(a.createdAt)}</td>
                <td className="p-3"><Badge tone={a.tool === "hub" ? "amber" : "blue"}>{toolName(a.tool)}</Badge></td>
                <td className="p-3">{a.user ? <>{a.user.name}<br /><span className="text-xs text-muted-foreground">{a.user.email}</span></> : "—"}</td>
                <td className="p-3">
                  {HUB_ACTIONS[a.action] && <span className="mr-1">{HUB_ACTIONS[a.action]}</span>}
                  <code className="text-xs text-muted-foreground">{a.action}</code>
                </td>
                <td className="p-3 text-muted-foreground">{a.entityType}{a.entityId ? ` · ${a.entityId.slice(0, 8)}` : ""}</td>
                <td className="p-3 text-muted-foreground">{a.ip}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Chưa có bản ghi.</td></tr>}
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
