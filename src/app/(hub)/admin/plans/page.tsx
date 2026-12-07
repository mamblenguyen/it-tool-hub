import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { deletePlan, savePlan } from "@/core/actions/billing";
import { TOOLS, TOOL_CATEGORY_LABEL, type ToolCategory } from "@/core/tools/registry";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Gói dịch vụ" };

type Plan = Awaited<ReturnType<typeof db.plan.findMany>>[number];

function PlanFields({ plan }: { plan?: Plan }) {
  const id = plan?.id ?? "new";
  const number = (name: keyof Plan & string, label: string, fallback: number) => (
    <div>
      <Label htmlFor={`${name}-${id}`}>{label}</Label>
      <Input id={`${name}-${id}`} name={name} type="number" min={0} defaultValue={plan ? Number(plan[name]) : fallback} required />
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div><Label htmlFor={`name-${id}`}>Tên gói</Label><Input id={`name-${id}`} name="name" defaultValue={plan?.name} required /></div>
        {number("priceMonthly", "Giá 1 tháng (₫, 0 = không bán)", 0)}
        {number("priceYearly", "Giá 1 năm (₫, 0 = không bán)", 0)}
        {number("maxMembers", "Số tài khoản tối đa", 1)}
        {number("aiPerDay", "Ảnh AI mỗi ngày", 20)}
        {number("position", "Thứ tự hiển thị", 0)}
      </div>
      <div><Label htmlFor={`description-${id}`}>Mô tả</Label><Textarea id={`description-${id}`} name="description" rows={2} defaultValue={plan?.description} /></div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Tool trong gói</legend>
        {(Object.keys(TOOL_CATEGORY_LABEL) as ToolCategory[]).map((category) => (
          <div key={category} className="mb-2">
            <p className="text-xs uppercase text-muted-foreground">{TOOL_CATEGORY_LABEL[category]}</p>
            <div className="mt-1 grid gap-1 sm:grid-cols-3 lg:grid-cols-4">
              {TOOLS.filter((t) => t.category === category).map((t) => (
                <label key={t.key} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="tools" value={t.key} defaultChecked={plan?.tools.includes(t.key)} /> {t.name}
                </label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isFree" defaultChecked={plan?.isFree} /> Gói miễn phí (mọi khách đều có, giá = 0; chỉ một gói)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={plan?.active ?? true} /> Đang bán (hiện ở bảng giá)</label>
    </div>
  );
}

export default async function PlansPage() {
  await requireSuperAdminPage("/admin/plans");
  const plans = await db.plan.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Gói dịch vụ</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sửa danh sách tool của một gói có hiệu lực ngay với khách đang dùng gói đó. Sửa giá chỉ áp dụng cho đơn mới.</p>
      </div>
      {plans.map((p) => (
        <section key={p.id} className="rounded-xl border bg-card p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-semibold">{p.name} {p.isFree && <Badge tone="blue">Miễn phí</Badge>} <Badge tone={p.active ? "green" : "muted"}>{p.active ? "Đang bán" : "Ngừng bán"}</Badge></h2>
            <ConfirmButton variant="destructive" label="Xóa gói" confirm={`Xóa gói "${p.name}"?`} action={deletePlan.bind(null, p.id)} />
          </div>
          <ActionForm action={savePlan.bind(null, p.id)} resetOnSuccess={false} submitLabel="Lưu gói">
            <PlanFields plan={p} />
          </ActionForm>
        </section>
      ))}
      <section className="rounded-xl border border-dashed bg-card p-5">
        <h2 className="mb-3 font-semibold">Thêm gói mới</h2>
        <ActionForm action={savePlan.bind(null, null)} submitLabel="Tạo gói">
          <PlanFields />
        </ActionForm>
      </section>
    </div>
  );
}
