import Link from "next/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { approveOrderAction, rejectOrderAction } from "@/core/actions/billing";
import { formatVnd, ORDER_STATUS_LABEL, ORDER_STATUS_TONE, PERIOD_LABEL, type OrderStatus } from "@/core/billing-model";
import { formatDate } from "@/core/utils";
import { ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Đơn hàng" };

const STATUSES = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  await requireSuperAdminPage("/admin/orders");
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 30;
  const where = {
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ code: { contains: q.toUpperCase() } }, { workspace: { name: { contains: q, mode: "insensitive" as const } } }] } : {}),
  };
  const [orders, total] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * size,
      take: size,
      include: { plan: { select: { name: true } }, workspace: { select: { name: true, phone: true, users: { where: { workspaceRole: "OWNER" }, select: { email: true }, take: 1 } } } },
    }),
    db.order.count({ where }),
  ]);
  const qs = (p: number) => new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}), page: String(p) }).toString();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Đơn hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Đối chiếu sao kê theo <b>mã đơn</b> trong nội dung chuyển khoản và số tiền, rồi mới bấm Duyệt.</p>
      </div>
      <form className="flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Mã đơn hoặc tên khách" className="w-60" />
        <Select name="status" defaultValue={status ?? ""} className="w-44" aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
        </Select>
        <Button type="submit" variant="outline">Lọc</Button>
      </form>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Mã đơn</th><th className="p-3">Khách</th><th className="p-3">Gói</th><th className="p-3">Số tiền</th><th className="p-3">Ngày tạo</th><th className="p-3">Trạng thái</th><th className="p-3">Thao tác</th></tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t align-top">
                <td className="p-3"><code className="font-semibold">{o.code}</code></td>
                <td className="p-3">{o.workspace.name}<span className="block text-xs text-muted-foreground">{o.workspace.users[0]?.email} · {o.workspace.phone}</span></td>
                <td className="p-3">{o.plan.name}<span className="block text-xs text-muted-foreground">{PERIOD_LABEL[o.period]}</span></td>
                <td className="p-3 font-medium">{formatVnd(o.amount)}</td>
                <td className="whitespace-nowrap p-3 text-muted-foreground">{formatDate(o.createdAt)}</td>
                <td className="p-3"><Badge tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge></td>
                <td className="p-3">
                  {(o.status === "PENDING" || o.status === "CLAIMED") && (
                    <span className="flex gap-2">
                      <ConfirmButton variant="default" label="Duyệt" confirm={`Đã nhận ${formatVnd(o.amount)} với nội dung ${o.code}?`} action={approveOrderAction.bind(null, o.id)} />
                      <ConfirmButton label="Từ chối" confirm={`Từ chối đơn ${o.code}?`} action={rejectOrderAction.bind(null, o.id)} />
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Chưa có đơn nào.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex gap-3 text-sm">
        {page > 1 && <Link className="text-primary" href={`?${qs(page - 1)}`}>← Trước</Link>}
        {page * size < total && <Link className="text-primary" href={`?${qs(page + 1)}`}>Sau →</Link>}
        <span className="text-muted-foreground">{total} đơn</span>
      </div>
    </div>
  );
}
