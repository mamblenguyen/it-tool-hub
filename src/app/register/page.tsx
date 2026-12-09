import { ThemeToggle } from "@/components/theme-toggle";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatVnd, PERIOD_LABEL, salePeriods } from "@/core/billing-model";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Đăng ký", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  if (await getCurrentUser()) redirect("/billing");
  const settings = await getBillingSettings();
  if (!signupOpen(settings)) redirect("/pricing");
  const { plan } = await searchParams;
  const all = await db.plan.findMany({ where: { active: true }, orderBy: [{ isFree: "desc" }, { position: "asc" }] });
  // gói trả phí chưa nhập giá thì chưa cho đăng ký
  const plans = all.filter((p) => p.isFree || salePeriods(p).length > 0);
  if (!plans.length) redirect("/pricing");

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-blue-500/5 via-transparent to-violet-500/10 px-4 py-10">
      <div className="fixed right-3 top-3">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Đăng ký IT Tool Hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {Number(settings.TRIAL_DAYS) > 0
            ? `Đăng ký là dùng ngay: gói miễn phí không tốn tiền, gói trả phí được dùng thử ${settings.TRIAL_DAYS} ngày.`
            : "Gói miễn phí dùng ngay. Gói trả phí dùng được sau khi chuyển khoản được duyệt."}
        </p>
        <RegisterForm
          defaultPlan={plans.some((p) => p.id === plan) ? plan! : plans[0].id}
          plans={plans.map((p) => ({ id: p.id, name: p.name, free: p.isFree, periods: salePeriods(p).map((o) => ({ value: o.period, label: `${PERIOD_LABEL[o.period]} · ${formatVnd(o.price)}` })) }))}
        />
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản? <Link href="/login?next=/billing" className="text-primary underline">Đăng nhập</Link>
        </p>
      </div>
    </main>
  );
}
