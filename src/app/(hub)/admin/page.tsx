import Link from "@/components/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Tổng quan" };

export default async function AdminOverview() {
  await requireSuperAdminPage("/admin");
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const where = { kind: "CUSTOMER" } as const;
  const [total, week, latest, settings] = await Promise.all([
    db.workspace.count({ where }),
    db.workspace.count({ where: { ...where, createdAt: { gte: weekAgo } } }),
    db.workspace.findMany({ where, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, name: true, createdAt: true } }),
    getBillingSettings(),
  ]);
  const cards = [
    { label: "Người đăng ký", value: total },
    { label: "Đăng ký trong 7 ngày", value: week },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Tổng quan quản trị</h1>
      {(!signupOpen(settings) || !settings.BANK_ACCOUNT) && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          {!signupOpen(settings) && <>Người ngoài <b>chưa tự đăng ký được</b>. </>}
          {!settings.BANK_ACCOUNT && <>Trang ủng hộ <b>chưa có số tài khoản</b>. </>}
          Cài đặt ở <Link href="/admin/payment" className="text-primary underline">Ủng hộ & đăng ký</Link>.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.label} href="/admin/customers" className="rounded-xl border bg-card p-5 shadow-xs hover:bg-muted">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-2xl font-bold">{c.value}</p>
          </Link>
        ))}
      </div>
      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Đăng ký gần đây</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {latest.map((w) => (
            <li key={w.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{w.name}</span>
              <span className="shrink-0 text-muted-foreground">{formatDate(w.createdAt)}</span>
            </li>
          ))}
          {latest.length === 0 && <li className="text-muted-foreground">Chưa có ai.</li>}
        </ul>
      </section>
    </div>
  );
}
