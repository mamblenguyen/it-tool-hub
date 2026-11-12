import { notFound, redirect } from "next/navigation";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { getSpaceRole } from "@/modules/docs/auth/access";
import { requireStaff } from "@/modules/docs/admin";
import { DocumentEditor } from "@/modules/docs/components/admin/document-editor";
import { toStringArray } from "@/modules/docs/lib/validation";
import { listVersions } from "@/modules/docs/services/documents";
import { availableActions, listEvents, RULES, STATUS_LABEL } from "@/modules/docs/services/review";

export const metadata = { title: "Chỉnh sửa tài liệu" };

export default async function EditDocument({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id }, include: { space: { select: { id: true, title: true, slug: true } } } });
  if (!doc) notFound();
  // Project-level check: outsiders get the same 404 as for a missing document.
  const role = await getSpaceRole(user, doc.spaceId);
  if (!role) notFound();
  if (!can(role, "content:read")) redirect("/docs/manage?denied=1");

  const [categories, versions, events] = await Promise.all([
    db.category.findMany({ where: { spaceId: doc.spaceId }, orderBy: { position: "asc" }, select: { id: true, title: true, spaceId: true } }),
    listVersions(id),
    listEvents(id),
  ]);

  return (
    <DocumentEditor
      key={`${doc.id}:${doc.currentVersion}:${doc.status}:${doc.updatedAt.getTime()}`}
      doc={{
        id: doc.id, spaceId: doc.spaceId, categoryId: doc.categoryId, title: doc.title, slug: doc.slug, summary: doc.summary ?? "", content: doc.content, status: doc.status,
        tags: toStringArray(doc.tags), seoTitle: doc.seoTitle ?? "", seoDescription: doc.seoDescription ?? "", canonicalUrl: doc.canonicalUrl ?? "", ogImage: doc.ogImage ?? "",
        position: doc.position, currentVersion: doc.currentVersion,
      }}
      spaces={[doc.space]}
      categories={categories}
      versions={versions.map((v) => ({ id: v.id, version: v.version, title: v.title, note: v.note, createdAt: v.createdAt.toISOString(), by: v.createdBy?.name ?? null }))}
      canWrite={can(role, "content:write")}
      canDelete={can(role, "content:delete")}
      review={{
        statusLabel: STATUS_LABEL[doc.status],
        actions: availableActions(doc.status, role).map((a) => ({ action: a, label: RULES[a].label })),
        events: events.map((e) => ({ id: e.id, kind: e.kind, body: e.body, version: e.version, createdAt: e.createdAt.toISOString(), by: e.user?.name ?? null })),
      }}
    />
  );
}
