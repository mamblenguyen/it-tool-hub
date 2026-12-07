import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { db } from "@/core/db";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatVnd } from "@/core/billing-model";
import { getTool } from "@/core/tools/registry";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Bảng giá" };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [plans, settings, user] = await Promise.all([
    db.plan.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { priceMonthly: "asc" }] }),
    getBillingSettings(),
    getCurrentUser(),
  ]);
  const open = signupOpen(settings);
  const target = (planId: string) => (user?.isCustomer ? "/billing" : `/register?plan=${planId}`);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Bảng giá IT Tool Hub</h1>
          <p className="mt-1 text-muted-foreground">
            {Number(settings.TRIAL_DAYS) > 0 ? `Dùng thử ${settings.TRIAL_DAYS} ngày, chưa cần trả tiền.` : "Chọn gói, chuyển khoản, được duyệt là dùng ngay."}
          </p>
        </div>
        <Button asChild variant="outline"><Link href={user ? "/" : "/login"}>{user ? "Vào Hub" : "Đăng nhập"}</Link></Button>
      </header>
      {!open && <p className="mt-6 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Hiện chưa mở đăng ký. {settings.CONTACT && `Liên hệ: ${settings.CONTACT}`}</p>}
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <section key={p.id} className="flex flex-col rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-4">
              {p.isFree && <p className="text-2xl font-bold">Miễn phí</p>}
              {p.priceMonthly > 0 && <p className="text-2xl font-bold">{formatVnd(p.priceMonthly)} <span className="text-sm font-normal text-muted-foreground">/ tháng</span></p>}
              {p.priceYearly > 0 && <p className={p.priceMonthly > 0 ? "text-sm text-muted-foreground" : "text-2xl font-bold"}>{formatVnd(p.priceYearly)} / năm</p>}
            </div>
            <ul className="mt-4 flex-1 space-y-1.5 text-sm">
              <li className="flex gap-2"><Check className="size-4 shrink-0 text-emerald-600" /> {p.maxMembers === 1 ? "1 tài khoản" : `Tối đa ${p.maxMembers} tài khoản`}</li>
              {p.tools.map((key) => (
                <li key={key} className="flex gap-2">
                  <Check className="size-4 shrink-0 text-emerald-600" />
                  <span>{getTool(key)?.name ?? key}{key === "ai-image-studio" ? ` (${p.aiPerDay} ảnh/ngày)` : ""}</span>
                </li>
              ))}
            </ul>
            {open && <Button asChild className="mt-5"><Link href={target(p.id)}>{p.isFree ? "Dùng miễn phí" : Number(settings.TRIAL_DAYS) > 0 && !user ? `Dùng thử ${settings.TRIAL_DAYS} ngày` : `Chọn gói ${p.name}`}</Link></Button>}
          </section>
        ))}
        {plans.length === 0 && <p className="text-muted-foreground">Chưa có gói nào đang bán.</p>}
      </div>
      <footer className="mt-10 flex gap-4 text-sm text-muted-foreground">
        <Link href="/terms" className="underline">Điều khoản sử dụng</Link>
        <Link href="/privacy" className="underline">Chính sách dữ liệu</Link>
        {settings.CONTACT && <span>Hỗ trợ: {settings.CONTACT}</span>}
      </footer>
    </main>
  );
}
