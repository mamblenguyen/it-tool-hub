import Link from "next/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatVnd, PERIOD_LABEL } from "@/core/billing-model";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Tổng quan" };

const DAY = 86_400_000;

export default async function AdminOverview() {
  await requireSuperAdminPage("/admin");
  const now = new Date();
  // đầu tháng theo giờ Việt Nam
  const vn = new Date(now.getTime() + 7 * 3_600_000);
  const monthStart = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1) - 7 * 3_600_000);

  const [waiting, revenue, activeCustomers, customers, expiring, settings] = await Promise.all([
    db.order.findMany({ where: { status: "CLAIMED" }, orderBy: { createdAt: "asc" }, take: 8, include: { workspace: { select: { name: true } }, plan: { select: { name: true } } } }),
    db.order.aggregate({ where: { status: "APPROVED", decidedAt: { gte: monthStart } }, _sum: { amount: true } }),
    db.subscription.count({ where: { endsAt: { gt: now } } }),
    db.workspace.count({ where: { kind: "CUSTOMER" } }),
    db.subscription.findMany({ where: { endsAt: { gt: now, lt: new Date(now.getTime() + 14 * DAY) } }, orderBy: { endsAt: "asc" }, take: 8, include: { workspace: { select: { name: true, phone: true } }, plan: { select: { name: true } } } }),
    getBillingSettings(),
  ]);

  const cards = [
    { label: "Đơn chờ duyệt", value: String(waiting.length), href: "/admin/orders?status=CLAIMED" },
    { label: "Doanh thu tháng này", value: formatVnd(revenue._sum.amount ?? 0), href: "/admin/orders?status=APPROVED" },
    { label: "Khách đang dùng", value: String(activeCustomers), href: "/admin/customers" },
    { label: "Tổng khách đăng ký", value: String(customers), href: "/admin/customers" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Tổng quan quản trị</h1>
      {!signupOpen(settings) && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          Đăng ký công khai đang <b>tắt</b>. Tạo gói ở <Link href="/admin/plans" className="text-primary underline">Gói dịch vụ</Link>, rồi nhập tài khoản nhận tiền và bật đăng ký ở{" "}
          <Link href="/admin/payment" className="text-primary underline">Thanh toán</Link>.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="rounded-xl border bg-card p-5 shadow-xs hover:bg-muted">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-2xl font-bold">{c.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Đơn đang chờ duyệt</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {waiting.map((o) => (
              <li key={o.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate"><code>{o.code}</code> · {o.workspace.name} · {o.plan.name} ({PERIOD_LABEL[o.period]})</span>
                <span className="shrink-0 font-medium">{formatVnd(o.amount)}</span>
              </li>
            ))}
            {waiting.length === 0 && <li className="text-muted-foreground">Không có đơn nào.</li>}
          </ul>
        </section>
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Sắp hết hạn (14 ngày)</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {expiring.map((s) => (
              <li key={s.workspaceId} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{s.workspace.name} · {s.plan.name} · {s.workspace.phone}</span>
                <span className="shrink-0 text-muted-foreground">{formatDate(s.endsAt)}</span>
              </li>
            ))}
            {expiring.length === 0 && <li className="text-muted-foreground">Không có khách nào.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
