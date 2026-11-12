import { notFound } from "next/navigation";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { getSpaceRole } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { EndpointEditor } from "@/modules/docs/components/admin/endpoint-editor";
import { toStringArray } from "@/modules/docs/lib/validation";
import { getEndpointForAdmin } from "@/modules/docs/services/api-reference";

export const metadata = { title: "Chỉnh sửa endpoint" };

const pretty = (v: unknown) => (v == null ? "" : JSON.stringify(v, null, 2));

export default async function EditEndpoint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const e = await getEndpointForAdmin(id).catch(() => null);
  if (!e) notFound();
  // Outsiders get the same 404 as for a missing endpoint.
  const role = await getSpaceRole(user, e.group.version.spaceId);
  if (!role) notFound();
  const projects = await myProjects(user);
  const roles = await Promise.all(projects.map((p) => getSpaceRole(user, p.id)));
  const writable = projects.filter((_, i) => can(roles[i], "api:write")).map((p) => p.id);
  const groups = await db.apiGroup.findMany({ where: { OR: [{ id: e.groupId }, { version: { spaceId: { in: writable } } }] }, orderBy: { position: "asc" }, include: { version: { select: { label: true, space: { select: { title: true } } } } } });
  return (
    <EndpointEditor
      key={e.updatedAt.toISOString()}
      canWrite={can(role, "api:write")}
      canDelete={can(role, "api:delete")}
      groups={groups.map((g) => ({ id: g.id, title: g.title, version: `${g.version.space.title} · ${g.version.label}` }))}
      initial={{
        id: e.id, groupId: e.groupId, slug: e.slug, method: e.method, path: e.path, summary: e.summary, description: e.description ?? "", authRequired: e.authRequired, authScheme: e.authScheme ?? "",
        requiredScopes: toStringArray(e.requiredScopes).join(", "), tags: toStringArray(e.tags).join(", "), deprecated: e.deprecated, deprecatedNote: e.deprecatedNote ?? "", published: e.published,
        requestContentType: e.requestContentType ?? "", requestBodySchemaJson: pretty(e.requestBodySchema), requestBodyExampleJson: pretty(e.requestBodyExample),
        parameters: e.parameters.map((p) => ({ location: p.location, name: p.name, required: p.required, type: p.type, description: p.description ?? "", example: p.example ?? "" })),
        responses: e.responses.map((r) => ({ statusCode: r.statusCode, description: r.description ?? "", exampleJson: pretty(r.example) })),
      }}
    />
  );
}
