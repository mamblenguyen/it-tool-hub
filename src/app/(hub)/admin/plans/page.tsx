import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { savePlan } from "@/core/actions/billing";
import { priceSummary } from "@/core/billing-model";
import { TOOLS, TOOL_CATEGORY_LABEL, type ToolCategory } from "@/core/tools/registry";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Gói dịch vụ" };

type Plan = Awaited<ReturnType<typeof db.plan.findMany>>[number];

function NumberField({ id, name, label, value, hint }: { id: string; name: string; label: string; value: number; hint?: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} type="number" min={0} defaultValue={value} required />
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Gói miễn phí: chọn vài tool cơ bản. */
function FreeForm({ plan }: { plan?: Plan }) {
  return (
    <div className="space-y-4">
      <input type="hidden" name="isFree" value="on" />
      <input type="hidden" name="active" value="on" />
      <input type="hidden" name="position" value="0" />
      <div className="grid gap-3 md:grid-cols-3">
        <div><Label htmlFor="free-name">Tên gói</Label><Input id="free-name" name="name" defaultValue={plan?.name ?? "Miễn phí"} required /></div>
        <NumberField id="free-members" name="maxMembers" label="Số tài khoản tối đa" value={plan?.maxMembers ?? 1} />
        <NumberField id="free-ai" name="aiPerDay" label="Ảnh AI mỗi ngày" value={plan?.aiPerDay ?? 0} />
        {/* các cột giá không dùng cho gói miễn phí */}
        <input type="hidden" name="priceMonthly" value="0" />
        <input type="hidden" name="priceYearly" value="0" />
        <input type="hidden" name="priceLifetime" value="0" />
      </div>
      <div><Label htmlFor="free-desc">Mô tả</Label><Textarea id="free-desc" name="description" rows={2} defaultValue={plan?.description ?? "Một số công cụ cơ bản, dùng mãi không mất tiền."} /></div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Công cụ khách được dùng miễn phí</legend>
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
      <p className="text-xs text-muted-foreground">Các tiện ích tính toán ở trang Tiện ích (lương, lãi vay, BMI, tuổi, tỷ giá...) luôn miễn phí và công khai, không cần chọn ở đây.</p>
    </div>
  );
}

/** Gói trả phí duy nhất: mọi tool, chỉ chỉnh giá và giới hạn. */
function PaidForm({ plan }: { plan?: Plan }) {
  return (
    <div className="space-y-4">
      <input type="hidden" name="active" value="on" />
      <input type="hidden" name="position" value="1" />
      <div className="grid gap-3 md:grid-cols-3">
        <div className="md:col-span-3"><Label htmlFor="paid-name">Tên gói</Label><Input id="paid-name" name="name" defaultValue={plan?.name ?? "Trọn bộ"} required /></div>
        <NumberField id="paid-life" name="priceLifetime" label="Giá trả một lần, dùng trọn đời (₫)" value={plan?.priceLifetime ?? 0} hint="0 = không bán cách này" />
        <NumberField id="paid-year" name="priceYearly" label="Giá 1 năm (₫)" value={plan?.priceYearly ?? 0} hint="0 = không bán cách này" />
        <NumberField id="paid-month" name="priceMonthly" label="Giá 1 tháng (₫)" value={plan?.priceMonthly ?? 0} hint="0 = không bán cách này" />
        <NumberField id="paid-members" name="maxMembers" label="Số tài khoản tối đa" value={plan?.maxMembers ?? 1} />
        <NumberField id="paid-ai" name="aiPerDay" label="Ảnh AI mỗi ngày" value={plan?.aiPerDay ?? 20} />
      </div>
      <div><Label htmlFor="paid-desc">Mô tả</Label><Textarea id="paid-desc" name="description" rows={2} defaultValue={plan?.description ?? "Dùng toàn bộ công cụ, kể cả công cụ mới thêm sau này."} /></div>
      <p className="rounded-md border bg-muted/40 p-3 text-sm">Gói này <b>gồm toàn bộ công cụ</b> ({TOOLS.length} công cụ hiện có), kể cả công cụ thêm sau này. Chưa nhập giá nào thì bảng giá hiện “Giá sẽ được cập nhật” và khách chưa mua được.</p>
    </div>
  );
}

export default async function PlansPage() {
  await requireSuperAdminPage("/admin/plans");
  const plans = await db.plan.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const free = plans.find((p) => p.isFree && p.active) ?? plans.find((p) => p.isFree);
  const paid = plans.find((p) => !p.isFree && p.active);
  const old = plans.filter((p) => !p.isFree && !p.active);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Gói dịch vụ</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chỉ có hai gói: <b>miễn phí</b> (vài công cụ cơ bản) và <b>trả phí</b> (toàn bộ công cụ). Sửa gói có hiệu lực ngay với khách đang dùng; sửa giá chỉ áp dụng cho đơn mới.</p>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">Gói miễn phí <Badge tone="blue">Ai cũng có</Badge></h2>
        <ActionForm action={savePlan.bind(null, free?.id ?? null)} resetOnSuccess={false} submitLabel="Lưu gói miễn phí">
          <FreeForm plan={free} />
        </ActionForm>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          Gói trả phí {paid ? <Badge tone={priceSummary(paid) ? "green" : "amber"}>{priceSummary(paid) ?? "Chưa nhập giá"}</Badge> : <Badge tone="amber">Chưa tạo</Badge>}
        </h2>
        <ActionForm action={savePlan.bind(null, paid?.id ?? null)} resetOnSuccess={false} submitLabel={paid ? "Lưu gói trả phí" : "Tạo gói trả phí"}>
          <PaidForm plan={paid} />
        </ActionForm>
      </section>

      {old.length > 0 && (
        <details className="rounded-xl border border-dashed bg-card p-5">
          <summary className="cursor-pointer text-sm font-medium">Gói cũ đã ngừng bán ({old.length})</summary>
          <p className="mt-2 text-sm text-muted-foreground">Giữ lại để đơn hàng và khách đã mua trước đây vẫn tra cứu được. Khách còn hạn ở các gói này vẫn dùng đúng danh sách công cụ cũ cho tới khi hết hạn.</p>
          <ul className="mt-2 space-y-1 text-sm">{old.map((p) => <li key={p.id}>{p.name} · {p.tools.length} công cụ</li>)}</ul>
        </details>
      )}
    </div>
  );
}
