"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetPassword, updateUser } from "@/core/actions/admin";
import { Button } from "@/components/ui/button";

/** Đặt lại mật khẩu (hiện một lần) và khóa / mở khóa một tài khoản của khách. */
export function CustomerAccount({ userId, email, active }: { userId: string; email: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  return (
    <span className="flex flex-wrap items-center gap-2">
      {message && <code className="rounded bg-muted px-2 py-1 text-xs">{message}</code>}
      <Button
        type="button" size="sm" variant="outline" disabled={pending}
        onClick={() => {
          if (!window.confirm(`Đặt lại mật khẩu của ${email}?`)) return;
          start(async () => {
            const r = await resetPassword(userId);
            setMessage(r.ok ? `Mật khẩu tạm: ${r.data.password}` : r.error.message);
          });
        }}
      >
        Đặt lại mật khẩu
      </Button>
      <Button
        type="button" size="sm" variant={active ? "destructive" : "outline"} disabled={pending}
        onClick={() => {
          if (!window.confirm(`${active ? "Khóa" : "Mở khóa"} ${email}?`)) return;
          start(async () => {
            const r = await updateUser(userId, { active: !active });
            if (!r.ok) setMessage(r.error.message);
            router.refresh();
          });
        }}
      >
        {active ? "Khóa" : "Mở khóa"}
      </Button>
    </span>
  );
}
