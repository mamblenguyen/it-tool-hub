"use client";

import { useRouter } from "next/navigation";
import { changePassword } from "@/core/actions/account";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label } from "@/components/ui/form";
import { PASSWORD_MIN } from "@/core/validation";

/** After a forced change, continue to the page the user wanted to open. */
export function PasswordForm({ next }: { next?: string }) {
  const router = useRouter();
  return (
    <ActionForm action={changePassword} submitLabel="Đổi mật khẩu" className="grid gap-3 sm:max-w-sm" onSuccess={() => next && router.push(next)}>
      <div>
        <Label htmlFor="current">Mật khẩu hiện tại</Label>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div>
        <Label htmlFor="next">Mật khẩu mới (tối thiểu {PASSWORD_MIN} ký tự)</Label>
        <Input id="next" name="next" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </div>
      <div>
        <Label htmlFor="confirm">Nhập lại mật khẩu mới</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
    </ActionForm>
  );
}
