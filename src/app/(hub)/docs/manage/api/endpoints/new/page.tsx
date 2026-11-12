import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { getSpaceRole } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { EndpointEditor } from "@/modules/docs/components/admin/endpoint-editor";

export const metadata = { title: "Thêm endpoint" };

export default async function NewEndpoint({ searchParams }: { searchParams: Promise<{ groupId?: string }> }) {
  const user = await requireStaff();
  const { groupId } = await searchParams;
  // Only groups of projects where the user may edit the API.
  const projects = await myProjects(user);
  const roles = await Promise.all(projects.map((p) => getSpaceRole(user, p.id)));
  const writable = projects.filter((_, i) => can(roles[i], "api:write")).map((p) => p.id);
  const groups = await db.apiGroup.findMany({ where: { version: { spaceId: { in: writable } } }, orderBy: { position: "asc" }, include: { version: { select: { label: true, space: { select: { title: true } } } } } });
  if (!groups.length) redirect("/docs/manage?denied=1");
  return (
    <EndpointEditor
      canWrite
      canDelete={false}
      groups={groups.map((g) => ({ id: g.id, title: g.title, version: `${g.version.space.title} · ${g.version.label}` }))}
      initial={{
        id: null, groupId: groups.find((g) => g.id === groupId)?.id ?? groups[0].id, slug: "", method: "GET", path: "/", summary: "", description: "", authRequired: true, authScheme: "bearerAuth",
        requiredScopes: "", tags: "", deprecated: false, deprecatedNote: "", published: true, requestContentType: "", requestBodySchemaJson: "", requestBodyExampleJson: "", parameters: [], responses: [{ statusCode: 200, description: "Thành công", exampleJson: "" }],
      }}
    />
  );
}
