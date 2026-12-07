import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { activePlans, PlanCards } from "@/modules/marketing/PlanCards";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Bảng giá" };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [plans, settings, user] = await Promise.all([activePlans(), getBillingSettings(), getCurrentUser()]);
  const open = signupOpen(settings);
  const trialDays = Number(settings.TRIAL_DAYS) || 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Bảng giá IT Tool Hub</h1>
          <p className="mt-1 text-muted-foreground">{trialDays > 0 ? `Dùng thử ${trialDays} ngày, chưa cần trả tiền.` : "Chọn gói, chuyển khoản, được duyệt là dùng ngay."}</p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {!user && <Button asChild variant="ghost"><Link href="/">Giới thiệu</Link></Button>}
          <Button asChild variant="outline"><Link href={user ? "/" : "/login"}>{user ? "Vào Hub" : "Đăng nhập"}</Link></Button>
        </div>
      </header>
      {!open && <p className="mt-6 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Hiện chưa mở đăng ký. {settings.CONTACT && `Liên hệ: ${settings.CONTACT}`}</p>}
      <div className="mt-8">
        <PlanCards plans={plans} open={open} trialDays={trialDays} isCustomer={!!user?.isCustomer} signedIn={!!user} />
      </div>
      <footer className="mt-10 flex flex-wrap gap-4 text-sm text-muted-foreground">
        <Link href="/terms" className="underline">Điều khoản sử dụng</Link>
        <Link href="/privacy" className="underline">Chính sách dữ liệu</Link>
        {settings.CONTACT && <span>Hỗ trợ: {settings.CONTACT}</span>}
      </footer>
    </main>
  );
}
