import Link from "@/components/link";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { pickSpace, requireStaff } from "@/modules/docs/admin";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Input, Label } from "@/components/ui/form";
import { deleteErrorCode, saveErrorCode } from "@/modules/docs/actions/structure";

export const metadata = { title: "Error catalog" };

export default async function ErrorsAdmin({ searchParams }: { searchParams: Promise<{ space?: string }> }) {
  const user = await requireStaff();
  const { space } = await searchParams;
  const { spaces, current, role } = await pickSpace(user, space);
  if (!current) return <p>Bạn chưa thuộc dự án nào.</p>;
  const errors = await db.errorCode.findMany({ where: { spaceId: current.id }, orderBy: [{ httpStatus: "asc" }, { code: "asc" }] });
  const canWrite = can(role, "api:write");
  const canDelete = can(role, "api:delete");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Error catalog</h1>
        <div className="ml-auto flex gap-2 text-sm">
          {spaces.map((s) => (
            <Link key={s.id} href={`?space=${s.slug}`} className={`rounded-md border px-3 py-1 ${s.id === current.id ? "bg-accent font-medium" : "hover:bg-muted"}`}>{s.title}</Link>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {errors.map((e) => (
          <ActionForm key={e.id} action={saveErrorCode.bind(null, e.id)} resetOnSuccess={false} submitLabel="Lưu" className="grid items-end gap-2 rounded-xl border bg-card shadow-xs p-4 md:grid-cols-[6rem_1fr_2fr_2fr_auto_auto]">
            <input type="hidden" name="spaceId" value={current.id} />
            <div><Label>HTTP</Label><Input name="httpStatus" type="number" defaultValue={e.httpStatus} disabled={!canWrite} /></div>
            <div><Label>Code</Label><Input name="code" defaultValue={e.code} disabled={!canWrite} /></div>
            <div>
              <Label>Tiêu đề / mô tả</Label>
              <Input name="title" defaultValue={e.title} disabled={!canWrite} />
              <Input name="description" className="mt-1" defaultValue={e.description ?? ""} disabled={!canWrite} />
            </div>
            <div><Label>Cách xử lý</Label><Input name="resolution" defaultValue={e.resolution ?? ""} disabled={!canWrite} /></div>
            <span />
            {canDelete && <ConfirmButton variant="destructive" label="Xóa" action={deleteErrorCode.bind(null, e.id)} />}
          </ActionForm>
        ))}
      </div>
      {canWrite && (
        <ActionForm action={saveErrorCode.bind(null, null)} submitLabel="Thêm mã lỗi" className="grid items-end gap-2 rounded-xl border bg-card shadow-xs p-4 md:grid-cols-[6rem_1fr_2fr_2fr]">
          <input type="hidden" name="spaceId" value={current.id} />
          <div><Label>HTTP</Label><Input name="httpStatus" type="number" defaultValue={400} /></div>
          <div><Label>Code</Label><Input name="code" required /></div>
          <div><Label>Tiêu đề</Label><Input name="title" required /><Input name="description" className="mt-1" placeholder="Mô tả" /></div>
          <div><Label>Cách xử lý</Label><Input name="resolution" /></div>
        </ActionForm>
      )}
    </div>
  );
}
