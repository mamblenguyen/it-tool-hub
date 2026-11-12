import "server-only";
import { db } from "@/core/db";
import { mapDbError } from "@/core/db-errors";
import { AppError } from "@/core/errors";
import { audit } from "@/core/audit";
import { parseJsonField, type EndpointInput } from "@/modules/docs/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

export async function getApiVersions(spaceId: string) {
  return db.apiVersion.findMany({ where: { spaceId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
}

export async function resolveApiVersion(spaceId: string, label?: string) {
  const versions = await getApiVersions(spaceId);
  if (!versions.length) return { versions, current: null };
  const current = (label ? versions.find((v) => v.label === label) : undefined) ?? (label ? undefined : (versions.find((v) => v.isDefault) ?? versions[0]));
  return { versions, current: current ?? null };
}

/** Group list with endpoints, used for the API sidebar. */
export async function getApiOutline(versionId: string, includeUnpublished = false, filter: Prisma.EndpointWhereInput = {}, groupId?: string) {
  return db.apiGroup.findMany({
    where: { versionId, ...(groupId && { id: groupId }) },
    orderBy: [{ position: "asc" }, { title: "asc" }],
    include: {
      endpoints: {
        where: { AND: [includeUnpublished ? {} : { published: true }, filter] },
        orderBy: [{ position: "asc" }, { path: "asc" }],
        select: {
          id: true, slug: true, method: true, path: true, summary: true, deprecated: true, createdAt: true, updatedAt: true,
          versionLabel: true, changeKind: true, breaking: true, changedAt: true, revision: true,
          // archived versions, so the docs can be shown as they were in an older version (version menu)
          revisions: { select: { revision: true, versionLabel: true, changeKind: true, breaking: true, changedAt: true, snapshot: true }, orderBy: { revision: "asc" } },
        },
      },
    },
  });
}

export async function getGroupDetail(versionId: string, groupSlug: string, includeUnpublished = false) {
  return db.apiGroup.findUnique({
    where: { versionId_slug: { versionId, slug: groupSlug } },
    include: {
      endpoints: {
        where: includeUnpublished ? {} : { published: true },
        orderBy: [{ position: "asc" }, { path: "asc" }],
        include: {
          parameters: { orderBy: { position: "asc" } },
          responses: { orderBy: { statusCode: "asc" } },
          examples: true,
          revisions: { orderBy: { revision: "desc" } },
        },
      },
    },
  });
}

export type EndpointDetail = NonNullable<Awaited<ReturnType<typeof getGroupDetail>>>["endpoints"][number];

/** Every version label used in this API version (current endpoints and archived revisions), for the version menu. */
export async function getReleaseLabels(versionId: string): Promise<string[]> {
  const [current, archived] = await Promise.all([
    db.endpoint.findMany({ where: { group: { versionId }, versionLabel: { not: null } }, distinct: ["versionLabel"], select: { versionLabel: true } }),
    db.endpointRevision.findMany({ where: { endpoint: { group: { versionId } }, versionLabel: { not: null } }, distinct: ["versionLabel"], select: { versionLabel: true } }),
  ]);
  return [...new Set([...current, ...archived].map((r) => r.versionLabel!))];
}

/** Every endpoint of the API version that ever changed, with the revisions needed to build the changelog. */
export async function getChangelogEndpoints(versionId: string, includeUnpublished = false) {
  return db.endpoint.findMany({
    where: {
      group: { versionId },
      ...(includeUnpublished ? {} : { published: true }),
      OR: [{ changeKind: { not: "INITIAL" } }, { revisions: { some: {} } }],
    },
    select: {
      id: true, slug: true, method: true, path: true, summary: true, versionLabel: true, changeKind: true, breaking: true, changeNotes: true, changedAt: true,
      group: { select: { slug: true, title: true } },
      revisions: { select: { revision: true, versionLabel: true, changeKind: true, breaking: true, changeNotes: true, changedAt: true }, orderBy: { revision: "desc" } },
    },
  });
}

export async function getSpaceServers(spaceId: string) {
  return db.apiServer.findMany({ where: { spaceId }, orderBy: { url: "asc" } });
}

export async function getErrorCatalog(spaceId: string) {
  return db.errorCode.findMany({ where: { spaceId }, orderBy: [{ httpStatus: "asc" }, { code: "asc" }] });
}

export async function getSchemas(versionId: string) {
  return db.apiSchema.findMany({ where: { versionId }, orderBy: { name: "asc" } });
}

export async function getEndpointForAdmin(id: string) {
  const e = await db.endpoint.findUnique({
    where: { id },
    include: { parameters: { orderBy: { position: "asc" } }, responses: { orderBy: { statusCode: "asc" } }, group: { include: { version: true } } },
  });
  if (!e) throw new AppError("NOT_FOUND", "Không tìm thấy endpoint");
  return e;
}

function endpointData(input: EndpointInput) {
  const { parameters, responses, requestBodySchemaJson, requestBodyExampleJson, groupId: _g, ...rest } = input;
  void _g;
  const schema = parseJsonField(requestBodySchemaJson, "requestBodySchemaJson");
  const example = parseJsonField(requestBodyExampleJson, "requestBodyExampleJson");
  return {
    scalar: {
      ...rest,
      requestBodySchema: (schema ?? undefined) as Prisma.InputJsonValue | undefined,
      requestBodyExample: (example ?? undefined) as Prisma.InputJsonValue | undefined,
    },
    parameters,
    responses: responses.map((r) => ({
      ...r,
      example: (parseJsonField(r.exampleJson ?? null, "responses") ?? undefined) as Prisma.InputJsonValue | undefined,
    })),
  };
}

export async function saveEndpoint(id: string | null, input: EndpointInput, userId: string) {
  const { scalar, parameters, responses } = endpointData(input);
  const paramRows = parameters.map((p, position) => ({ ...p, position }));
  const respRows = responses.map(({ exampleJson: _e, ...r }) => {
    void _e;
    return r;
  });
  try {
    return await db.$transaction(async (tx) => {
      let endpointId = id;
      if (id) {
        // The editor does not expose these fields, so carry them over to avoid losing imported data.
        const [oldParams, oldResps] = await Promise.all([
          tx.endpointParameter.findMany({ where: { endpointId: id }, select: { location: true, name: true, schema: true } }),
          tx.endpointResponse.findMany({ where: { endpointId: id }, select: { statusCode: true, contentType: true, schema: true } }),
        ]);
        for (const p of paramRows as Array<Record<string, unknown>>) {
          const old = oldParams.find((o) => o.location === p.location && o.name === p.name);
          if (old?.schema != null) p.schema = old.schema;
        }
        for (const r of respRows as Array<Record<string, unknown>>) {
          const old = oldResps.find((o) => o.statusCode === r.statusCode);
          if (old) {
            r.contentType = old.contentType ?? undefined;
            if (old.schema != null) r.schema = old.schema;
          }
        }
        await tx.endpoint.update({ where: { id }, data: scalar });
        await tx.endpointParameter.deleteMany({ where: { endpointId: id } });
        await tx.endpointResponse.deleteMany({ where: { endpointId: id } });
      } else {
        const created = await tx.endpoint.create({ data: { ...scalar, groupId: input.groupId } });
        endpointId = created.id;
      }
      await tx.endpointParameter.createMany({ data: paramRows.map((p) => ({ ...p, endpointId: endpointId! })) });
      await tx.endpointResponse.createMany({ data: respRows.map((r) => ({ ...r, endpointId: endpointId! })) });
      await audit(userId, id ? "endpoint.update" : "endpoint.create", "Endpoint", endpointId, { path: input.path, method: input.method }, tx);
      return endpointId!;
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    mapDbError(e, "Slug hoặc tham số bị trùng");
  }
}

export async function deleteEndpoint(id: string, userId: string) {
  try {
    await db.endpoint.delete({ where: { id } });
    await audit(userId, "endpoint.delete", "Endpoint", id);
  } catch (e) {
    mapDbError(e);
  }
}

/** Counts for the dashboard, limited to the given projects (undefined = every project). */
export async function dashboardStats(spaceIds?: string[]) {
  const inSpace = spaceIds ? { spaceId: { in: spaceIds } } : {};
  const inVersion = spaceIds ? { version: { spaceId: { in: spaceIds } } } : {};
  const inGroup = { group: inVersion };
  const [documents, published, drafts, inReview, categories, endpoints, deprecated, groups, feedbackUp, feedbackDown] = await Promise.all([
    db.document.count({ where: inSpace }),
    db.document.count({ where: { ...inSpace, status: "PUBLISHED" } }),
    db.document.count({ where: { ...inSpace, status: { in: ["DRAFT", "CHANGES_REQUESTED", "APPROVED"] } } }),
    db.document.count({ where: { ...inSpace, status: "IN_REVIEW" } }),
    db.category.count({ where: inSpace }),
    db.endpoint.count({ where: inGroup }),
    db.endpoint.count({ where: { ...inGroup, deprecated: true } }),
    db.apiGroup.count({ where: inVersion }),
    db.feedback.count({ where: { helpful: true, document: inSpace } }),
    db.feedback.count({ where: { helpful: false, document: inSpace } }),
  ]);
  return { documents, published, drafts, inReview, categories, endpoints, deprecated, groups, feedbackUp, feedbackDown };
}
