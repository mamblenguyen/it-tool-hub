import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { requirePageUser } from "@/core/auth/session";
import { placeOrder, updateOwnOrder } from "@/core/actions/billing";
import { getBillingSettings, vietQrUrl } from "@/core/billing";
import { formatVnd, isLifetime, ORDER_STATUS_LABEL, ORDER_STATUS_TONE, PERIOD_LABEL, planTools, salePeriods } from "@/core/billing-model";
import { getTool } from "@/core/tools/registry";
import { formatDate } from "@/core/utils";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/form";

export const metadata: Metadata = { title: "Gói & thanh toán", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const user = await requirePageUser("/billing");
  if (!user.isCustomer) redirect("/");
  const isOwner = user.workspaceRole === "OWNER";

  const [subscription, orders, plans, settings] = await Promise.all([
    db.subscription.findUnique({ where: { workspaceId: user.workspaceId }, include: { plan: true } }),
    db.order.findMany({ where: { workspaceId: user.workspaceId }, orderBy: { createdAt: "desc" }, take: 20, include: { plan: { select: { name: true } } } }),
    db.plan.findMany({ where: { active: true, isFree: false }, orderBy: { position: "asc" } }),
    getBillingSettings(),
  ]);
  const active = !!subscription && subscription.endsAt > new Date();
  const open = orders.find((o) => o.status === "PENDING" || o.status === "CLAIMED");
  const qr = open ? vietQrUrl(settings, open.amount, open.code) : null;
  const forever = !!subscription && active && isLifetime(subscription.endsAt);
  // đã mua trọn đời thì không còn gì để mua thêm
  const options = forever ? [] : plans.flatMap((p) => salePeriods(p).map((o) => ({ planId: p.id, period: o.period, label: `${p.name} · ${PERIOD_LABEL[o.period]} · ${formatVnd(o.price)}` })));

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <h1 className="text-2xl font-bold">Gói & thanh toán</h1>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{subscription ? `Gói ${subscription.plan.name}` : "Bạn đang dùng phần miễn phí"}</h2>
          {subscription && <Badge tone={active ? "green" : "red"}>{active ? (subscription.trial ? "Đang dùng thử" : "Đang dùng") : "Đã hết hạn"}</Badge>}
        </div>
        {subscription ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {isLifetime(subscription.endsAt) ? "Dùng trọn đời" : `Hạn đến ${formatDate(subscription.endsAt)}`} · tối đa {subscription.plan.maxMembers} tài khoản · {subscription.plan.allTools ? "toàn bộ công cụ" : planTools(subscription.plan).map((k) => getTool(k)?.name ?? k).join(", ")}
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Mua gói trọn bộ bên dưới để dùng toàn bộ công cụ. Chuyển khoản, quản trị viên duyệt xong là dùng được ngay.</p>
        )}
        {subscription && !active && <p className="mt-2 text-sm text-destructive">Dữ liệu của bạn vẫn được giữ. Bạn vẫn dùng được các tool miễn phí; mua gói để mở lại toàn bộ.</p>}
      </section>

      {open && isOwner && (
        <section className="grid gap-6 rounded-xl border-2 border-primary/40 bg-card p-5 shadow-sm md:grid-cols-[1fr_auto]">
          <div className="space-y-2 text-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold">Đơn {open.code} <Badge tone={ORDER_STATUS_TONE[open.status]}>{ORDER_STATUS_LABEL[open.status]}</Badge></h2>
            <p>Gói {open.plan.name} · {PERIOD_LABEL[open.period]}</p>
            <p>Ngân hàng: <b>{settings.BANK_ID}</b></p>
            <p>Số tài khoản: <b>{settings.BANK_ACCOUNT}</b>{settings.BANK_ACCOUNT_NAME && ` (${settings.BANK_ACCOUNT_NAME})`}</p>
            <p>Số tiền: <b>{formatVnd(open.amount)}</b></p>
            <p>Nội dung chuyển khoản: <code className="rounded bg-muted px-2 py-0.5 font-bold">{open.code}</code> (ghi đúng để được duyệt nhanh)</p>
            {open.status === "CLAIMED" && <p className="text-muted-foreground">Đã ghi nhận. Quản trị viên sẽ kiểm tra và kích hoạt. {settings.CONTACT && `Hỗ trợ: ${settings.CONTACT}`}</p>}
            <div className="flex gap-2 pt-2">
              {open.status === "PENDING" && <ConfirmButton variant="default" label="Tôi đã chuyển khoản" action={updateOwnOrder.bind(null, open.id, "claim")} />}
              <ConfirmButton label="Hủy đơn" confirm={`Hủy đơn ${open.code}? Chỉ hủy khi bạn chưa chuyển tiền.`} action={updateOwnOrder.bind(null, open.id, "cancel")} />
            </div>
          </div>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh QR từ dịch vụ VietQR
            <img src={qr} alt={`Mã QR chuyển khoản đơn ${open.code}`} width={260} className="mx-auto self-start rounded-lg border bg-white" />
          )}
        </section>
      )}

      {isOwner && open?.status !== "CLAIMED" && options.length > 0 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">{subscription ? "Gia hạn hoặc mua thêm" : "Mua gói trọn bộ"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Gia hạn cùng gói được cộng thêm vào hạn hiện tại. Đổi sang gói khác tính từ ngày duyệt, thời gian còn lại của gói cũ không được cộng.</p>
          <div className="mt-3 space-y-2">
            {options.map((o) => (
              <ActionForm key={`${o.planId}-${o.period}`} action={placeOrder} submitLabel="Tạo đơn" className="flex flex-wrap items-center justify-between gap-3 border-b pb-2 [&>button]:mt-0">
                <input type="hidden" name="planId" value={o.planId} />
                <input type="hidden" name="period" value={o.period} />
                <span className="text-sm">{o.label}</span>
              </ActionForm>
            ))}
          </div>
        </section>
      )}
      {!isOwner && <p className="text-sm text-muted-foreground">Chỉ chủ tài khoản mới mua hoặc gia hạn gói.</p>}

      {orders.length > 0 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Lịch sử đơn hàng</h2>
          <ul className="mt-3 divide-y text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><code>{o.code}</code> · {o.plan.name} · {PERIOD_LABEL[o.period]} · {formatVnd(o.amount)}</span>
                <span className="flex items-center gap-2 text-muted-foreground">{formatDate(o.createdAt)} <Badge tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
