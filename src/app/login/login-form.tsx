"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { login } from "@/core/actions/auth";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, null);
  const error = state && !state.ok ? state.error : null;
  // React xóa ô nhập sau mỗi lần gửi: giữ email / mật khẩu để gửi lại cùng mã 6 số
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // đã hỏi mã thì giữ ô mã cả khi gặp lỗi khác (nhập sai quá nhiều lần)
  const [needCode, setNeedCode] = useState(false);
  if (error?.fields?.code && !needCode) setNeedCode(true);
  return (
    <form action={action} className="mt-6 space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <FieldError message={error?.fields?.email} />
      </div>
      <div>
        <Label htmlFor="password">Mật khẩu</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {needCode && (
        <div>
          <Label htmlFor="code">Mã 6 số (hoặc mã dự phòng)</Label>
          <Input id="code" name="code" autoComplete="one-time-code" autoFocus required />
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} Đăng nhập
      </Button>
    </form>
  );
}
