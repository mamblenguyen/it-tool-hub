import Link from "@/components/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { createUser } from "@/core/actions/admin";
import { TOOLS } from "@/core/tools/registry";
import { PASSWORD_MIN } from "@/core/validation";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { UserRow, type AdminUserRow, type ToolColumn } from "./user-row";

export const metadata = { title: "Tài khoản nội bộ" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; tool?: string; status?: string }> }) {
  const me = await requireSuperAdminPage("/admin/users");
  const { q = "", tool = "", status = "" } = await searchParams;
  const query = q.trim().slice(0, 100);

  const users = await db.user.findMany({
    where: {
      AND: [
        { workspaceId: INTERNAL_WORKSPACE_ID }, // khách hàng quản lý ở /admin/customers
        query? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { email: { contains: query, mode: "insensitive" as const } }] } : {},
        tool ? { OR: [{ systemRole: "SUPER_ADMIN" as const }, { toolAccess: { some: { tool } } }] } : {},
        status === "locked" ? { active: false } : status === "active" ? { active: true } : {},
      ],
    },
    orderBy: [{ systemRole: "asc" }, { name: "asc" }],
    include: {
      toolAccess: { select: { tool: true, role: true } },
      _count: { select: { sessions: { where: { expiresAt: { gt: new Date() } } } } },
    },
  });

  const rows: AdminUserRow[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    systemRole: u.systemRole,
    active: u.active,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    sessions: u._count.sessions,
    tools: Object.fromEntries(u.toolAccess.map((a) => [a.tool, a.role])),
  }));
  const columns: ToolColumn[] = TOOLS.map((t) => ({ key: t.key, name: t.name, roles: t.roles.map((r) => ({ value: r.value, label: r.label })) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tài khoản nội bộ & phân quyền</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Chọn vai trò trong từng công cụ; “Không có” nghĩa là người đó không thấy công cụ. Super Admin có toàn quyền ở mọi công cụ.
          </p>
        </div>
        <form className="flex flex-wrap items-end gap-2">
          <Input name="q" defaultValue={query} placeholder="Tìm tên hoặc email..." className="w-56" />
          <Select name="tool" defaultValue={tool} className="w-40" aria-label="Lọc theo công cụ">
            <option value="">Mọi công cụ</option>
            {TOOLS.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </Select>
          <Select name="status" defaultValue={status} className="w-36" aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="locked">Đã khóa</option>
          </Select>
          <Button type="submit" variant="outline">Lọc</Button>
          {(query || tool || status) && <Link href="/admin/users" className="px-2 py-2 text-sm text-muted-foreground hover:text-foreground">Xóa lọc</Link>}
        </form>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3">Tài khoản</th>
              <th className="p-3">Hệ thống</th>
              {TOOLS.map((t) => (
                <th key={t.key} className="p-3">
                  <span className="flex items-center gap-1.5"><t.icon className="size-3.5" /> {t.name}</span>
                </th>
              ))}
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => <UserRow key={u.id} user={u} tools={columns} isSelf={u.id === me.id} />)}
            {rows.length === 0 && (
              <tr><td colSpan={TOOLS.length + 4} className="p-6 text-center text-muted-foreground">Không có tài khoản phù hợp.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Tạo tài khoản</h2>
        <p className="mt-1 text-sm text-muted-foreground">Gửi mật khẩu tạm cho người dùng qua kênh riêng; họ sẽ phải đổi ở lần đăng nhập đầu tiên.</p>
        <ActionForm action={createUser} submitLabel="Tạo tài khoản" className="mt-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div><Label htmlFor="new-name">Họ tên</Label><Input id="new-name" name="name" required /></div>
            <div><Label htmlFor="new-email">Email</Label><Input id="new-email" name="email" type="email" required autoComplete="off" /></div>
            <div>
              <Label htmlFor="new-password">Mật khẩu tạm (≥ {PASSWORD_MIN} ký tự)</Label>
              <Input id="new-password" name="password" type="text" minLength={PASSWORD_MIN} required autoComplete="off" />
            </div>
            <div>
              <Label htmlFor="new-system">Vai trò hệ thống</Label>
              <Select id="new-system" name="systemRole" defaultValue="USER">
                <option value="USER">Người dùng</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </Select>
            </div>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-4">
            {TOOLS.map((t) => (
              <div key={t.key}>
                <Label htmlFor={`new-tool-${t.key}`}>{t.name}</Label>
                <Select id={`new-tool-${t.key}`} name={`tool:${t.key}`} defaultValue="">
                  <option value="">— Không có —</option>
                  {t.roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </Select>
              </div>
            ))}
          </div>
        </ActionForm>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Vai trò trong từng công cụ</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          {TOOLS.map((t) => (
            <div key={t.key}>
              <h3 className="flex items-center gap-1.5 text-sm font-medium"><t.icon className="size-4" /> {t.name}</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {t.roles.map((r) => (
                  <li key={r.value}><span className="font-medium">{r.label}:</span> <span className="text-muted-foreground">{r.description}</span></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
