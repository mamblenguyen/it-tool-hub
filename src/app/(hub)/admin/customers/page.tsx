import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { setSubscriptionEnd } from "@/core/actions/billing";
import { formatDate } from "@/core/utils";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { CustomerAccount } from "./customer-account";

export const metadata = { title: "Khách hàng" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuperAdminPage("/admin/customers");
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const contains = { contains: q, mode: "insensitive" as const };
  const customers = await db.workspace.findMany({
    where: { kind: "CUSTOMER", ...(q ? { OR: [{ name: contains }, { phone: contains }, { users: { some: { email: contains } } }] } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      subscription: { include: { plan: { select: { name: true } } } },
      users: { orderBy: [{ workspaceRole: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, active: true, workspaceRole: true } },
    },
  });
  const now = new Date();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Khách hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Mỗi khách là một không gian riêng. Bạn quản lý tài khoản và thời hạn ở đây, không xem được dữ liệu của khách trong các tool.</p>
      </div>
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Tên, email hoặc số điện thoại" className="w-72" />
        <Button type="submit" variant="outline">Tìm</Button>
      </form>
      {customers.length === 0 && <p className="text-sm text-muted-foreground">Chưa có khách hàng nào.</p>}
      {customers.map((c) => {
        const sub = c.subscription;
        const active = !!sub && sub.endsAt > now;
        return (
          <section key={c.id} className="rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{c.name}</h2>
              <Badge tone={active ? "green" : sub ? "red" : "amber"}>{active ? "Đang dùng" : sub ? "Hết hạn" : "Chưa kích hoạt"}</Badge>
              <span className="text-sm text-muted-foreground">
                {c.phone} · đăng ký {formatDate(c.createdAt)}
                {sub && ` · gói ${sub.plan.name}, hạn ${formatDate(sub.endsAt)}`}
              </span>
            </div>
            <ul className="mt-3 divide-y text-sm">
              {c.users.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{u.name} · {u.email} <span className="text-muted-foreground">({u.workspaceRole === "OWNER" ? "chủ" : "thành viên"}{u.active ? "" : ", đã khóa"})</span></span>
                  <CustomerAccount userId={u.id} email={u.email} active={u.active} />
                </li>
              ))}
            </ul>
            {sub && (
              <ActionForm action={setSubscriptionEnd} resetOnSuccess={false} submitLabel="Đổi ngày hết hạn" className="mt-3 flex flex-wrap items-center gap-3 [&>button]:mt-0">
                <input type="hidden" name="workspaceId" value={c.id} />
                <Input name="endsAt" type="date" defaultValue={new Date(sub.endsAt.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)} className="w-44" aria-label="Ngày hết hạn" />
              </ActionForm>
            )}
          </section>
        );
      })}
    </div>
  );
}
