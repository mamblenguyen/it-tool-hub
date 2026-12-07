import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatVnd } from "@/core/billing-model";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Đăng ký", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  if (await getCurrentUser()) redirect("/billing");
  if (!signupOpen(await getBillingSettings())) redirect("/pricing");
  const { plan } = await searchParams;
  const plans = await db.plan.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { priceMonthly: "asc" }] });
  if (!plans.length) redirect("/pricing");

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-blue-500/5 via-transparent to-violet-500/10 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Đăng ký IT Tool Hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">Bước tiếp theo là trang chuyển khoản. Tài khoản dùng được sau khi thanh toán được duyệt.</p>
        <RegisterForm
          defaultPlan={plans.some((p) => p.id === plan) ? plan! : plans[0].id}
          plans={plans.map((p) => ({ id: p.id, name: p.name, month: p.priceMonthly > 0 ? formatVnd(p.priceMonthly) : null, year: p.priceYearly > 0 ? formatVnd(p.priceYearly) : null }))}
        />
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản? <Link href="/login?next=/billing" className="text-primary underline">Đăng nhập</Link>
        </p>
      </div>
    </main>
  );
}
