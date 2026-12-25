"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { confirmTwoFactor, disableTwoFactor, startTwoFactor } from "@/core/actions/two-factor";
import type { ActionResult } from "@/core/errors";

export function TwoFactorPanel({ enabled, recoveryLeft }: { enabled: boolean; recoveryLeft: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);

  const submit = <T,>(action: (fd: FormData) => Promise<ActionResult<T>>, done: (data: T) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await action(fd);
      if (!r.ok) return setError(r.error.message);
      setError("");
      done(r.data);
      router.refresh();
    });
  };
  const button = (label: string) => (
    <Button type="submit" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} {label}</Button>
  );
  const password = <div><Label htmlFor="tfa-password">Mật khẩu hiện tại</Label><Input id="tfa-password" name="password" type="password" autoComplete="current-password" required /></div>;
  const code = <div><Label htmlFor="tfa-code">Mã 6 số</Label><Input id="tfa-code" name="code" inputMode="numeric" autoComplete="one-time-code" required /></div>;

  let body: React.ReactNode;
  if (codes) {
    body = (
      <div className="space-y-3">
        <p className="text-sm font-medium">Đã bật. Lưu các mã dự phòng này ngay, chúng chỉ hiện một lần. Mất điện thoại thì dùng một mã để đăng nhập.</p>
        <ul className="grid grid-cols-2 gap-1 rounded-lg border bg-muted p-3 font-mono text-sm sm:grid-cols-4">
          {codes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <Button type="button" variant="outline" onClick={() => setCodes(null)}>Tôi đã lưu</Button>
      </div>
    );
  } else if (enabled) {
    body = (
      <form onSubmit={submit(disableTwoFactor, () => setSetup(null))} className="max-w-sm space-y-3">
        <p className="text-sm">Đang bật. Còn <b>{recoveryLeft}</b> mã dự phòng. Để tắt (hoặc tạo lại mã dự phòng), nhập mật khẩu và một mã.</p>
        {password}
        {code}
        {button("Tắt đăng nhập 2 lớp")}
      </form>
    );
  } else if (setup) {
    body = (
      <form onSubmit={submit(confirmTwoFactor, (c) => { setSetup(null); setCodes(c); })} className="max-w-sm space-y-3">
        <p className="text-sm">Mở Google Authenticator (hoặc ứng dụng tương tự), quét mã này rồi nhập 6 số đang hiện.</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR dạng data URL */}
        <img src={setup.qr} alt="Mã QR đăng nhập 2 lớp" width={220} height={220} className="rounded-lg border bg-white" />
        <p className="break-all text-xs text-muted-foreground">Không quét được thì nhập khóa: <code>{setup.secret}</code></p>
        {code}
        {button("Bật")}
      </form>
    );
  } else {
    body = (
      <form onSubmit={submit(startTwoFactor, setSetup)} className="max-w-sm space-y-3">
        {password}
        {button("Bắt đầu cài đặt")}
      </form>
    );
  }

  return (
    <>
      {body}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </>
  );
}
