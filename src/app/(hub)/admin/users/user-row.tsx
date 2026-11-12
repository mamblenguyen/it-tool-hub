"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { KeyRound, Loader2, LogOut } from "lucide-react";
import { resetPassword, revokeSessions, setToolAccess, updateUser } from "@/core/actions/admin";
import type { ActionResult } from "@/core/errors";
import { Badge, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  systemRole: "SUPER_ADMIN" | "USER";
  active: boolean;
  lastLoginAt: string | null;
  sessions: number;
  tools: Record<string, string>;
};

export type ToolColumn = { key: string; name: string; roles: { value: string; label: string }[] };

export function UserRow({ user, tools, isSelf }: { user: AdminUserRow; tools: ToolColumn[]; isSelf: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const apply = (fn: () => Promise<ActionResult<unknown>>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : r.error.message);
      router.refresh();
    });
  };

  const isSuper = user.systemRole === "SUPER_ADMIN";

  return (
    <tr className={`border-t align-top ${user.active ? "" : "opacity-60"}`}>
      <td className="p-3">
        <p className="font-medium">
          {user.name}
          {isSelf && <span className="ml-2 text-xs text-muted-foreground">(bạn)</span>}
        </p>
        <p className="text-xs text-muted-foreground">{user.email}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {user.lastLoginAt ? `Đăng nhập gần nhất ${new Date(user.lastLoginAt).toLocaleString("vi-VN")}` : "Chưa đăng nhập"} · {user.sessions} phiên
        </p>
        {tempPassword && (
          <p className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
            Mật khẩu tạm (chỉ hiện một lần): <code className="select-all font-mono font-semibold">{tempPassword}</code>
            <br />Người dùng sẽ phải đổi mật khẩu khi đăng nhập.
          </p>
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </td>
      <td className="p-3">
        <Select
          aria-label="Vai trò hệ thống"
          className="w-36"
          value={user.systemRole}
          disabled={pending || isSelf}
          onChange={(e) => {
            const v = e.target.value as AdminUserRow["systemRole"];
            apply(() => updateUser(user.id, { systemRole: v }), v === "SUPER_ADMIN" ? `Cấp quyền Super Admin cho ${user.name}? Người này sẽ quản lý được mọi tài khoản và có toàn quyền ở mọi công cụ.` : undefined);
          }}
        >
          <option value="USER">Người dùng</option>
          <option value="SUPER_ADMIN">Super Admin</option>
        </Select>
      </td>
      {tools.map((t) => (
        <td key={t.key} className="p-3">
          {isSuper ? (
            <Badge tone="amber" title="Super Admin có vai trò cao nhất ở mọi công cụ">{t.roles[0].label}</Badge>
          ) : (
            <Select
              aria-label={`Quyền ${t.name}`}
              className="w-36"
              value={user.tools[t.key] ?? ""}
              disabled={pending}
              onChange={(e) => apply(() => setToolAccess(user.id, t.key, e.target.value || null))}
            >
              <option value="">— Không có —</option>
              {t.roles.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
          )}
        </td>
      ))}
      <td className="p-3">
        <div className="flex flex-col items-start gap-1.5">
          <Badge tone={user.active ? "green" : "red"}>{user.active ? "Hoạt động" : "Đã khóa"}</Badge>
          {!isSelf && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => apply(() => updateUser(user.id, { active: !user.active }), user.active ? `Khóa tài khoản ${user.name}? Người này bị đăng xuất ngay trên mọi thiết bị.` : undefined)}>
              {user.active ? "Khóa" : "Mở khóa"}
            </Button>
          )}
        </div>
      </td>
      <td className="p-3">
        <div className="flex flex-col items-start gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Đặt lại mật khẩu cho ${user.name}? Mật khẩu cũ hết hiệu lực và người này bị đăng xuất.`)) return;
              start(async () => {
                const r = await resetPassword(user.id);
                if (r.ok) setTempPassword(r.data.password);
                setError(r.ok ? null : r.error.message);
                router.refresh();
              });
            }}
          >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />} Đặt lại mật khẩu
          </Button>
          {user.sessions > 0 && !isSelf && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => apply(() => revokeSessions(user.id), `Đăng xuất ${user.name} khỏi mọi thiết bị?`)}>
              <LogOut className="size-3.5" /> Đăng xuất mọi nơi
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
