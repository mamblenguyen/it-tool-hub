import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { requirePageUser } from "@/core/auth/session";
import { addMember, resetMemberPassword, setMemberActive } from "@/core/actions/billing";
import { PASSWORD_MIN } from "@/core/validation";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Label } from "@/components/ui/form";

export const metadata: Metadata = { title: "Thành viên", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await requirePageUser("/team");
  if (!user.isCustomer || user.workspaceRole !== "OWNER") redirect("/");
  const [members, subscription] = await Promise.all([
    db.user.findMany({ where: { workspaceId: user.workspaceId }, orderBy: [{ workspaceRole: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, active: true, workspaceRole: true } }),
    db.subscription.findUnique({ where: { workspaceId: user.workspaceId }, include: { plan: { select: { maxMembers: true } } } }),
  ]);
  const active = !!subscription && subscription.endsAt > new Date();
  const used = members.filter((m) => m.active).length;
  const max = subscription?.plan.maxMembers ?? 1;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Thành viên</h1>
        <p className="mt-1 text-sm text-muted-foreground">Đang dùng {used} / {max} tài khoản của gói. Thành viên cùng thấy dữ liệu Công việc và Tài liệu của đội.</p>
      </div>

      <section className="divide-y rounded-xl border bg-card shadow-xs">
        {members.map((m) => (
          <div key={m.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{m.name} · {m.email} <Badge tone={m.workspaceRole === "OWNER" ? "blue" : m.active ? "green" : "red"}>{m.workspaceRole === "OWNER" ? "Chủ" : m.active ? "Hoạt động" : "Đã khóa"}</Badge></span>
              {m.workspaceRole === "MEMBER" && (
                <ConfirmButton label={m.active ? "Khóa" : "Mở khóa"} confirm={`${m.active ? "Khóa" : "Mở khóa"} ${m.email}?`} action={setMemberActive.bind(null, m.id, !m.active)} />
              )}
            </div>
            {m.workspaceRole === "MEMBER" && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Đặt lại mật khẩu</summary>
                <ActionForm action={resetMemberPassword} submitLabel="Đặt mật khẩu tạm" className="mt-2 flex flex-wrap items-center gap-2 [&>button]:mt-0">
                  <input type="hidden" name="userId" value={m.id} />
                  <Input name="password" type="text" minLength={PASSWORD_MIN} required autoComplete="off" placeholder={`Mật khẩu tạm (≥ ${PASSWORD_MIN} ký tự)`} className="w-64" />
                </ActionForm>
              </details>
            )}
          </div>
        ))}
      </section>

      {active && used < max ? (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Thêm thành viên</h2>
          <p className="mt-1 text-sm text-muted-foreground">Gửi mật khẩu tạm cho người đó qua kênh riêng; họ phải đổi ở lần đăng nhập đầu.</p>
          <ActionForm action={addMember} submitLabel="Thêm" className="mt-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div><Label htmlFor="m-name">Họ tên</Label><Input id="m-name" name="name" required /></div>
              <div><Label htmlFor="m-email">Email</Label><Input id="m-email" name="email" type="email" required autoComplete="off" /></div>
              <div><Label htmlFor="m-password">Mật khẩu tạm</Label><Input id="m-password" name="password" type="text" minLength={PASSWORD_MIN} required autoComplete="off" /></div>
            </div>
          </ActionForm>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{active ? "Đã đủ số tài khoản của gói. Đổi gói lớn hơn ở trang Gói & thanh toán." : "Gói chưa kích hoạt hoặc đã hết hạn nên chưa thêm được thành viên."}</p>
      )}
    </main>
  );
}
