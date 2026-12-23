"use client";

import { useActionState, useState } from "react";
import Link from "@/components/link";
import { Loader2 } from "lucide-react";
import { register } from "@/core/actions/billing";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form";

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, null);
  const error = state && !state.ok ? state.error : null;
  // controlled: React resets uncontrolled fields after a form action, and retyping everything after one error is painful
  const [v, setV] = useState({ name: "", email: "", password: "", accept: false });
  const set = (key: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [key]: e.target.value }));

  const input = (name: "name" | "email" | "password", label: string, props: React.ComponentProps<"input">) => (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} value={v[name]} onChange={set(name)} {...props} />
      <FieldError message={error?.fields?.[name]} />
    </div>
  );

  return (
    <form action={action} className="mt-5 space-y-3">
      {input("name", "Họ tên", { required: true, autoComplete: "name" })}
      {input("email", "Email đăng nhập", { required: true, type: "email", autoComplete: "username" })}
      {input("password", "Mật khẩu (tối thiểu 10 ký tự)", { required: true, type: "password", minLength: 10, autoComplete: "new-password" })}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="accept" className="mt-1" checked={v.accept} onChange={(e) => setV((s) => ({ ...s, accept: e.target.checked }))} required />
        <span>
          Tôi đồng ý với <Link href="/terms" target="_blank" className="text-primary underline">điều khoản</Link> và{" "}
          <Link href="/privacy" target="_blank" className="text-primary underline">chính sách dữ liệu</Link>.
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} Đăng ký
      </Button>
    </form>
  );
}
