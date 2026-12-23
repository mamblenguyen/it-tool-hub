import Link from "@/components/link";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { pickSpace, requireStaff } from "@/modules/docs/admin";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Input, Label, Select } from "@/components/ui/form";
import { addSpaceMember, deleteCategory, deleteNavItem, deleteSpace, removeSpaceMember, saveCategory, saveNavItem, saveSpace } from "@/modules/docs/actions/structure";

export const metadata = { title: "Danh mục & menu" };

export default async function StructurePage({ searchParams }: { searchParams: Promise<{ space?: string }> }) {
  const user = await requireStaff();
  const { space: slug } = await searchParams;
  const { spaces, current, role } = await pickSpace(user, slug);
  const canWrite = can(role, "content:write");
  const canDelete = can(role, "content:delete");
  const canSpace = can(user.role, "space:manage");

  const [categories, navItems] = current
    ? await Promise.all([
        db.category.findMany({ where: { spaceId: current.id }, orderBy: [{ position: "asc" }, { title: "asc" }], include: { _count: { select: { documents: true } } } }),
        db.navItem.findMany({ where: { spaceId: current.id }, orderBy: [{ location: "asc" }, { position: "asc" }] }),
      ])
    : [[], []];

  const [members, allUsers] = canSpace && current
    ? await Promise.all([
        db.spaceMember.findMany({ where: { spaceId: current.id }, orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, email: true, toolAccess: { where: { tool: "docs" }, select: { role: true } } } } } }),
        // Accounts with Docs access below tool-admin level (tool admins and Super Admins already see every space)
        db.user.findMany({
          where: { workspaceId: user.workspaceId, active: true, systemRole: "USER", toolAccess: { some: { tool: "docs", role: { not: "ADMIN" } } } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, email: true, toolAccess: { where: { tool: "docs" }, select: { role: true } } },
        }),
      ])
    : [[], []];
  const docsRole = (u: { toolAccess: { role: string }[] }) => u.toolAccess[0]?.role;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Danh mục & menu</h1>
        <div className="ml-auto flex flex-wrap gap-2 text-sm">
          {spaces.map((s) => (
            <Link key={s.id} href={`?space=${s.slug}`} className={`rounded-md border px-3 py-1 ${s.id === current?.id ? "bg-accent font-medium" : "hover:bg-muted"}`}>{s.title}</Link>
          ))}
        </div>
      </div>

      {canSpace && (
        <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
          <h2 className="font-semibold">Bộ tài liệu (space)</h2>
          {spaces.map((s) => (
            <ActionForm key={s.id} action={saveSpace.bind(null, s.id)} resetOnSuccess={false} submitLabel="Cập nhật" className="grid items-end gap-2 border-b pb-3 md:grid-cols-[1fr_1fr_2fr_auto_auto]">
              <div><Label>Tên</Label><Input name="title" defaultValue={s.title} required /></div>
              <div><Label>Slug</Label><Input name="slug" defaultValue={s.slug} required /></div>
              <div><Label>Mô tả</Label><Input name="description" defaultValue={s.description ?? ""} /></div>
              <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="isPublic" defaultChecked={s.isPublic} /> Công khai</label>
              <div className="pb-0.5"><ConfirmButton variant="destructive" label="Xóa" confirm={`Xóa space "${s.title}" cùng toàn bộ tài liệu và API?`} action={deleteSpace.bind(null, s.id)} /></div>
            </ActionForm>
          ))}
          <ActionForm action={saveSpace.bind(null, null)} submitLabel="Thêm space" className="grid items-end gap-2 md:grid-cols-[1fr_1fr_2fr_auto]">
            <div><Label>Tên</Label><Input name="title" required /></div>
            <div><Label>Slug</Label><Input name="slug" required placeholder="my-docs" /></div>
            <div><Label>Mô tả</Label><Input name="description" /></div>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="isPublic" defaultChecked /> Công khai</label>
          </ActionForm>
        </section>
      )}

      {current && canSpace && (
        <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
          <h2 className="font-semibold">Thành viên dự án — {current.title}</h2>
          <p className="text-xs text-muted-foreground">
            {current.isPublic ? "Dự án công khai: ai cũng đọc được bản đã xuất bản; chỉ thành viên mới thấy bản nháp và quy trình review." : "Dự án nội bộ: chỉ thành viên (và quản trị viên) mới xem được."}
            {" "}Vai trò trong dự án không vượt quá vai trò của tài khoản. Quản trị viên luôn có toàn quyền.
          </p>
          <ul className="divide-y text-sm">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-medium">{m.user.name}</span><span className="text-muted-foreground">{m.user.email}</span>
                <span className="rounded bg-muted px-1.5 text-xs">{m.role === "EDITOR" ? "Biên tập" : "Người duyệt"}</span>
                {docsRole(m.user) === "REVIEWER" && m.role === "EDITOR" && <span className="text-xs text-amber-600">tài khoản chỉ là Reviewer nên bị giới hạn quyền</span>}
                <span className="ml-auto"><ConfirmButton variant="destructive" label="Gỡ" confirm={`Gỡ ${m.user.name} khỏi dự án?`} action={removeSpaceMember.bind(null, current.id, m.user.id)} /></span>
              </li>
            ))}
            {members.length === 0 && <li className="py-2 text-muted-foreground">Chưa có thành viên nào.</li>}
          </ul>
          <ActionForm action={addSpaceMember} submitLabel="Thêm / đổi vai trò" className="grid items-end gap-2 md:grid-cols-[2fr_1fr]">
            <input type="hidden" name="spaceId" value={current.id} />
            <div>
              <Label>Người dùng</Label>
              <Select name="userId" required defaultValue="">
                <option value="" disabled>— Chọn —</option>
                {allUsers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email}) · {docsRole(u)}</option>)}
              </Select>
            </div>
            <div>
              <Label>Vai trò trong dự án</Label>
              <Select name="role" defaultValue="EDITOR"><option value="EDITOR">Biên tập (viết docs)</option><option value="REVIEWER">Người duyệt (review)</option></Select>
            </div>
          </ActionForm>
        </section>
      )}

      {current && (
        <>
          <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
            <h2 className="font-semibold">Danh mục — {current.title}</h2>
            {categories.map((c) => (
              <ActionForm key={c.id} action={saveCategory.bind(null, c.id)} resetOnSuccess={false} submitLabel="Lưu" className="grid items-end gap-2 border-b pb-3 md:grid-cols-[2fr_2fr_2fr_6rem_auto_auto]">
                <input type="hidden" name="spaceId" value={current.id} />
                <div><Label>Tên</Label><Input name="title" defaultValue={c.title} required disabled={!canWrite} /></div>
                <div><Label>Slug</Label><Input name="slug" defaultValue={c.slug} required disabled={!canWrite} /></div>
                <div>
                  <Label>Danh mục cha</Label>
                  <Select name="parentId" defaultValue={c.parentId ?? ""} disabled={!canWrite}>
                    <option value="">— Gốc —</option>
                    {categories.filter((o) => o.id !== c.id).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                  </Select>
                </div>
                <div><Label>Thứ tự</Label><Input name="position" type="number" min={0} defaultValue={c.position} disabled={!canWrite} /></div>
                <span className="pb-2 text-xs text-muted-foreground">{c._count.documents} tài liệu</span>
                {canDelete && <div className="pb-0.5"><ConfirmButton variant="destructive" label="Xóa" confirm={`Xóa danh mục "${c.title}"? Tài liệu bên trong sẽ về gốc.`} action={deleteCategory.bind(null, c.id)} /></div>}
              </ActionForm>
            ))}
            {canWrite && (
              <ActionForm action={saveCategory.bind(null, null)} submitLabel="Thêm danh mục" className="grid items-end gap-2 md:grid-cols-[2fr_2fr_2fr_6rem]">
                <input type="hidden" name="spaceId" value={current.id} />
                <div><Label>Tên</Label><Input name="title" required /></div>
                <div><Label>Slug</Label><Input name="slug" required /></div>
                <div>
                  <Label>Danh mục cha</Label>
                  <Select name="parentId" defaultValue=""><option value="">— Gốc —</option>{categories.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</Select>
                </div>
                <div><Label>Thứ tự</Label><Input name="position" type="number" min={0} defaultValue={0} /></div>
              </ActionForm>
            )}
          </section>

          <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
            <h2 className="font-semibold">Menu header / footer</h2>
            {navItems.map((n) => (
              <ActionForm key={n.id} action={saveNavItem.bind(null, n.id)} resetOnSuccess={false} submitLabel="Lưu" className="grid items-end gap-2 border-b pb-3 md:grid-cols-[8rem_2fr_3fr_6rem_auto_auto]">
                <input type="hidden" name="spaceId" value={current.id} />
                <div><Label>Vị trí</Label><Select name="location" defaultValue={n.location} disabled={!canWrite}><option value="HEADER">Header</option><option value="FOOTER">Footer</option></Select></div>
                <div><Label>Nhãn</Label><Input name="label" defaultValue={n.label} required disabled={!canWrite} /></div>
                <div><Label>URL</Label><Input name="url" defaultValue={n.url} required disabled={!canWrite} /></div>
                <div><Label>Thứ tự</Label><Input name="position" type="number" min={0} defaultValue={n.position} disabled={!canWrite} /></div>
                <span />
                {canDelete && <div className="pb-0.5"><ConfirmButton variant="destructive" label="Xóa" action={deleteNavItem.bind(null, n.id)} /></div>}
              </ActionForm>
            ))}
            {canWrite && (
              <ActionForm action={saveNavItem.bind(null, null)} submitLabel="Thêm mục menu" className="grid items-end gap-2 md:grid-cols-[8rem_2fr_3fr_6rem]">
                <input type="hidden" name="spaceId" value={current.id} />
                <div><Label>Vị trí</Label><Select name="location" defaultValue="HEADER"><option value="HEADER">Header</option><option value="FOOTER">Footer</option></Select></div>
                <div><Label>Nhãn</Label><Input name="label" required /></div>
                <div><Label>URL</Label><Input name="url" required placeholder="/docs/docs/quickstart hoặc https://…" /></div>
                <div><Label>Thứ tự</Label><Input name="position" type="number" min={0} defaultValue={0} /></div>
              </ActionForm>
            )}
          </section>
        </>
      )}
    </div>
  );
}
