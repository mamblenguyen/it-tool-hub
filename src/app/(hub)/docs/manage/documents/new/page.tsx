import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { getSpaceRole } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { DocumentEditor } from "@/modules/docs/components/admin/document-editor";

export const metadata = { title: "Tạo tài liệu" };

export default async function NewDocument({ searchParams }: { searchParams: Promise<{ space?: string }> }) {
  const user = await requireStaff();
  const { space: wanted } = await searchParams;
  // Only projects where the user may write.
  const all = await myProjects(user);
  const roles = await Promise.all(all.map((s) => getSpaceRole(user, s.id)));
  const writable = all.filter((_, i) => can(roles[i], "content:write"));
  if (!writable.length) redirect("/docs/manage?denied=1");
  const ordered = [...writable.filter((s) => s.slug === wanted), ...writable.filter((s) => s.slug !== wanted)];
  const categories = await db.category.findMany({ where: { spaceId: { in: writable.map((s) => s.id) } }, orderBy: { position: "asc" }, select: { id: true, title: true, spaceId: true } });
  return (
    <DocumentEditor
      doc={null}
      spaces={ordered.map((s) => ({ id: s.id, title: s.title, slug: s.slug }))}
      categories={categories}
      versions={[]}
      canWrite
      canDelete={false}
      review={null}
    />
  );
}
