import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { formatDate } from "@/core/utils";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { CustomerAccount } from "./customer-account";

export const metadata = { title: "Người đăng ký" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuperAdminPage("/admin/customers");
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const contains = { contains: q, mode: "insensitive" as const };
  const customers = await db.workspace.findMany({
    where: { kind: "CUSTOMER", ...(q ? { OR: [{ name: contains }, { users: { some: { email: contains } } }] } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      users: { orderBy: [{ workspaceRole: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, active: true, workspaceRole: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Người đăng ký</h1>
        <p className="mt-1 text-sm text-muted-foreground">Mỗi người đăng ký là một không gian riêng. Bạn khóa hoặc đặt lại tài khoản ở đây, không xem được dữ liệu của họ trong các tool.</p>
      </div>
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Tên hoặc email" className="w-72" />
        <Button type="submit" variant="outline">Tìm</Button>
      </form>
      {customers.length === 0 && <p className="text-sm text-muted-foreground">Chưa có ai đăng ký.</p>}
      {customers.map((c) => (
          <section key={c.id} className="rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{c.name}</h2>
              <span className="text-sm text-muted-foreground">đăng ký {formatDate(c.createdAt)}</span>
            </div>
            <ul className="mt-3 divide-y text-sm">
              {c.users.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{u.name} · {u.email} <span className="text-muted-foreground">({u.workspaceRole === "OWNER" ? "chủ" : "thành viên"}{u.active ? "" : ", đã khóa"})</span></span>
                  <CustomerAccount userId={u.id} email={u.email} active={u.active} />
                </li>
              ))}
            </ul>
          </section>
      ))}
    </div>
  );
}
