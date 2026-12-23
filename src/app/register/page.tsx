import { ThemeToggle } from "@/components/theme-toggle";
import type { Metadata } from "next";
import Link from "@/components/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Đăng ký", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/tools");
  if (!signupOpen(await getBillingSettings())) redirect("/login");

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-blue-500/5 via-transparent to-violet-500/10 px-4 py-10">
      <div className="fixed right-3 top-3">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Đăng ký IT Tool Hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">Miễn phí, dùng được mọi công cụ.</p>
        <RegisterForm />
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Đã có tài khoản? <Link href="/login" className="text-primary underline">Đăng nhập</Link>
        </p>
      </div>
    </main>
  );
}
