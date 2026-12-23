import { getBillingSettings, signupOpen } from "@/core/billing";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Metadata } from "next";
import Link from "@/components/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/session";
import { TOOLS } from "@/core/tools/registry";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : undefined;
  if (await getCurrentUser()) redirect(safe ?? "/");
  const open = signupOpen(await getBillingSettings());
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-blue-500/5 via-transparent to-violet-500/10 px-4">
      <div className="fixed right-3 top-3">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã có kích thước cố định */}
          <img src="/icons/icon-192.png" alt="IT Tool Hub" width={64} height={64} className="size-16 rounded-2xl shadow-md" />
          <h1 className="mt-3 text-2xl font-bold">IT Tool Hub</h1>
          <p className="mt-1 text-sm text-muted-foreground">Một tài khoản cho mọi công cụ</p>
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Đăng nhập</h2>
          <LoginForm next={safe} />
          <p className="mt-4 text-xs text-muted-foreground">Quên mật khẩu? Liên hệ quản trị viên để được đặt lại.</p>
          {open && <p className="mt-2 text-sm">Chưa có tài khoản? <Link href="/register" className="text-primary underline">Đăng ký miễn phí</Link></p>}
        </div>
        <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {TOOLS.map((t) => (
            <li key={t.key} className="flex items-center gap-1">
              <t.icon className="size-3.5" /> {t.name}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
