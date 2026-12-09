"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { register } from "@/core/actions/billing";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/form";

type PlanOption = { id: string; name: string; free: boolean; periods: { value: string; label: string }[] };

export function RegisterForm({ plans, defaultPlan }: { plans: PlanOption[]; defaultPlan: string }) {
  const [state, action, pending] = useActionState(register, null);
  const error = state && !state.ok ? state.error : null;
  // controlled: React resets uncontrolled fields after a form action, and retyping everything after one error is painful
  const [v, setV] = useState({ planId: defaultPlan, period: "MONTH", name: "", company: "", phone: "", email: "", password: "", accept: false });
  const set = (key: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [key]: e.target.value }));
  const plan = plans.find((p) => p.id === v.planId) ?? plans[0];
  // cách mua đang chọn phải có trong gói; không thì lấy cách đầu tiên (trọn đời được xếp trước)
  const period = plan.free ? "MONTH" : plan.periods.some((o) => o.value === v.period) ? v.period : (plan.periods[0]?.value ?? "MONTH");

  const input = (name: "name" | "company" | "phone" | "email" | "password", label: string, props: React.ComponentProps<"input">) => (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} value={v[name]} onChange={set(name)} {...props} />
      <FieldError message={error?.fields?.[name]} />
    </div>
  );

  return (
    <form action={action} className="mt-5 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="planId">Gói</Label>
          <Select id="planId" name="planId" value={v.planId} onChange={set("planId")}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="period">Thời hạn</Label>
          <Select id="period" name="period" value={period} onChange={set("period")}>
            {plan.free && <option value="MONTH">Không thời hạn · Miễn phí</option>}
            {plan.periods.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
      </div>
      {input("name", "Họ tên", { required: true, autoComplete: "name" })}
      {input("company", "Công ty / đội nhóm (không bắt buộc)", { autoComplete: "organization" })}
      {input("phone", "Số điện thoại", { required: true, type: "tel", autoComplete: "tel" })}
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
