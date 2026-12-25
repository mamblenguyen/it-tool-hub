import { ThemeGrid } from "@/components/theme/ThemePicker";
import type { Metadata } from "next";
import { Monitor } from "lucide-react";
import { db } from "@/core/db";
import { currentSessionId, requirePageUser } from "@/core/auth/session";
import { signOutOtherDevices } from "@/core/actions/account";
import { TOOLS, roleLabel } from "@/core/tools/registry";
import { formatDate } from "@/core/utils";
import { ConfirmButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/form";
import { PasswordForm } from "./password-form";
import { TwoFactorPanel } from "./two-factor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tài khoản của tôi", robots: { index: false } };

const safeNext = (n?: string) => (n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/account") ? n : undefined);

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ force?: string; next?: string }> }) {
  const user = await requirePageUser("/account");
  const { force, next } = await searchParams;
  const [sessions, thisSession, account, tfa] = await Promise.all([
    db.session.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
    currentSessionId(),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { createdAt: true, lastLoginAt: true } }),
    db.twoFactor.findUnique({ where: { userId: user.id }, select: { enabled: true, recovery: true } }),
  ]);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 md:px-8">
        <h1 className="text-2xl font-bold">Tài khoản của tôi</h1>

        {(force || user.mustChangePassword) && (
          <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
            Bạn đang dùng mật khẩu tạm do quản trị viên cấp. Hãy đặt mật khẩu mới trước khi tiếp tục.
          </p>
        )}

        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Giao diện</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">Áp dụng ngay và được nhớ trên thiết bị này.</p>
          <ThemeGrid className="sm:grid-cols-2 lg:grid-cols-3" />
        </section>

        <section className="grid gap-6 rounded-xl border bg-card p-5 shadow-xs md:grid-cols-2">
          <dl className="space-y-3 text-sm">
            <div><dt className="text-muted-foreground">Họ tên</dt><dd className="font-medium">{user.name}</dd></div>
            <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium">{user.email}</dd></div>
            <div><dt className="text-muted-foreground">Vai trò hệ thống</dt><dd>{user.systemRole === "SUPER_ADMIN" ? <Badge tone="amber">Super Admin</Badge> : <Badge>Người dùng</Badge>}</dd></div>
            <div><dt className="text-muted-foreground">Tạo lúc / Đăng nhập gần nhất</dt><dd>{formatDate(account.createdAt)} · {account.lastLoginAt ? formatDate(account.lastLoginAt) : "—"}</dd></div>
          </dl>
          <div>
            <h2 className="text-sm text-muted-foreground">Quyền trong từng công cụ</h2>
            <ul className="mt-2 divide-y rounded-lg border">
              {TOOLS.map((t) => (
                <li key={t.key} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <t.icon className="size-4 text-muted-foreground" /> {t.name}
                  <span className="ml-auto">{user.tools[t.key] ? <Badge tone="blue">{roleLabel(t.key, user.tools[t.key])}</Badge> : <span className="text-xs text-muted-foreground">Chưa có quyền</span>}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Quyền do Super Admin cấp. Cần thêm quyền, hãy liên hệ Super Admin.</p>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Đổi mật khẩu</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Đổi mật khẩu sẽ đăng xuất mọi thiết bị khác.</p>
          <PasswordForm next={safeNext(next)} />
        </section>

        {(user.systemRole === "SUPER_ADMIN" || tfa?.enabled) && (
          <section className="rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">Đăng nhập 2 lớp</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">Ngoài mật khẩu, đăng nhập cần thêm mã 6 số trên điện thoại của bạn.</p>
            <TwoFactorPanel enabled={!!tfa?.enabled} recoveryLeft={tfa?.recovery.length ?? 0} />
          </section>
        )}

        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Thiết bị đang đăng nhập ({sessions.length})</h2>
            {sessions.length > 1 && <ConfirmButton action={signOutOtherDevices} label="Đăng xuất các thiết bị khác" confirm="Đăng xuất mọi thiết bị khác ngoài thiết bị này?" />}
          </div>
          <ul className="mt-3 divide-y text-sm">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-start gap-3 py-2.5">
                <Monitor className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate">{s.userAgent ?? "Không rõ trình duyệt"}</p>
                  <p className="text-xs text-muted-foreground">IP {s.ip ?? "—"} · đăng nhập {formatDate(s.createdAt)}</p>
                </div>
                {s.id === thisSession && <Badge tone="green" className="ml-auto shrink-0">Thiết bị này</Badge>}
              </li>
            ))}
          </ul>
        </section>
      </main>
  );
}
