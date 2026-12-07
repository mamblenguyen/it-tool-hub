import "server-only";
import { db } from "@/core/db";
import type { DocStatus, HttpMethod, Prisma } from "@/generated/prisma/client";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";

export type SearchHit =
  | { kind: "doc"; id: string; title: string; excerpt: string; href: string; group: string; status: DocStatus; project: string }
  | { kind: "endpoint"; id: string; title: string; method: HttpMethod; path: string; href: string; deprecated: boolean; project: string };

export type SearchResults = { docs: Extract<SearchHit, { kind: "doc" }>[]; endpoints: Extract<SearchHit, { kind: "endpoint" }>[] };

/** Which non-public content the caller may see: every project of the workspace ("all"), or only the listed ones. */
export type SearchScope = string[] | "all";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const MEMBER_STATUSES: DocStatus[] = ["PUBLISHED", "DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"];

/**
 * Lowercase + strip Vietnamese / Latin diacritics ("Đăng nhập" → "dang nhap"), the JS twin of the SQL function hub_fold()
 * (migration 20261113000000_unaccent_search). Keeps the string length for the common precomposed letters, so an index
 * found in the folded text points at the same place in the original.
 */
export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFC")
    .toLowerCase();
}

function excerpt(content: string, q: string): string {
  const flat = content.replace(/```[\s\S]*?```/g, " ").replace(/[#>*_`|-]+/g, " ").replace(/\s+/g, " ").trim();
  const i = fold(flat).indexOf(fold(q));
  if (i < 0) return flat.slice(0, 140);
  const start = Math.max(0, i - 50);
  return (start > 0 ? "…" : "") + flat.slice(start, start + 160) + (start + 160 < flat.length ? "…" : "");
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Searches title, summary, content, tags (docs) and method / path / summary (endpoints).
 * Everyone sees published content of public projects; members additionally see unpublished
 * documents and hidden endpoints of the projects in `scope`. Archived documents are never returned.
 */
export async function search(rawQuery: string, opts: { scope: SearchScope; limit?: number; workspaceId?: string }): Promise<SearchResults> {
  const q = rawQuery.trim().slice(0, 100);
  if (q.length < 2) return { docs: [], endpoints: [] };
  const limit = opts.limit ?? 8;
  // "public" content that may show up in search is limited to one workspace (the internal one for anonymous visitors)
  const workspaceId = opts.workspaceId ?? INTERNAL_WORKSPACE_ID;
  const publicSpace = { isPublic: true, workspaceId };
  // Prisma's `contains` does not escape LIKE wildcards, so user-typed % and _ would match everything
  // (backslash is the default escape character of LIKE / ILIKE in PostgreSQL).
  const like = escapeLike(q);

  // Candidates matched without diacritics on both sides ("sap xep" finds "Sắp xếp"), through hub_fold() and its trigram
  // indexes. Tags live in a JSON column and are matched on the serialised array. Visibility is applied by the Prisma
  // query below, not here; the workspace filter is repeated here so other workspaces cannot fill up the LIMIT.
  const pattern = `%${like}%`;
  const scoped = opts.scope === "all" ? [] : opts.scope;
  const docRows = await db.$queryRaw<{ id: string }[]>`
    SELECT d.id FROM "Document" d JOIN "Space" s ON s.id = d."spaceId"
    WHERE (s."workspaceId" = ${workspaceId} OR s.id = ANY(${scoped}::text[]))
      AND (hub_fold(d.title) LIKE hub_fold(${pattern})
       OR hub_fold(coalesce(d.summary, '')) LIKE hub_fold(${pattern})
       OR hub_fold(d.content) LIKE hub_fold(${pattern})
       OR hub_fold(d.tags::text) LIKE hub_fold(${pattern}))
    LIMIT 200`;

  const docVisibility: Prisma.DocumentWhereInput =
    opts.scope === "all"
      ? { status: { in: MEMBER_STATUSES }, space: { workspaceId } }
      : { OR: [{ status: "PUBLISHED", space: publicSpace }, { spaceId: { in: opts.scope }, status: { in: MEMBER_STATUSES } }] };

  const docs = await db.document.findMany({
    where: {
      AND: [
        docVisibility,
        { id: { in: docRows.map((r) => r.id) } },
      ],
    },
    take: 40,
    select: { id: true, title: true, slug: true, summary: true, content: true, status: true, space: { select: { slug: true, title: true } }, category: { select: { title: true } } },
  });

  const ql = fold(q);
  const ranked = docs
    .map((d) => ({ d, score: fold(d.title) === ql ? 3 : fold(d.title).includes(ql) ? 2 : 1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const methodMatch = METHODS.find((m) => m === q.toUpperCase().split(/\s+/)[0]);
  const pathTerm = methodMatch ? q.slice(methodMatch.length).trim() : q;
  const endpointVisibility: Prisma.EndpointWhereInput =
    opts.scope === "all"
      ? { group: { version: { space: { workspaceId } } } }
      : { OR: [{ published: true, group: { version: { space: publicSpace } } }, { group: { version: { spaceId: { in: opts.scope } } } }] };

  const endpointRows = methodMatch
    ? []
    : await db.$queryRaw<{ id: string }[]>`
        SELECT e.id FROM "Endpoint" e
        JOIN "ApiGroup" g ON g.id = e."groupId" JOIN "ApiVersion" v ON v.id = g."versionId" JOIN "Space" s ON s.id = v."spaceId"
        WHERE (s."workspaceId" = ${workspaceId} OR s.id = ANY(${scoped}::text[]))
          AND (hub_fold(e.path) LIKE hub_fold(${pattern})
           OR hub_fold(e.summary) LIKE hub_fold(${pattern})
           OR hub_fold(coalesce(e."operationId", '')) LIKE hub_fold(${pattern}))
        LIMIT 200`;

  const endpoints = await db.endpoint.findMany({
    where: {
      AND: [
        endpointVisibility,
        {
          OR: methodMatch
            ? [{ method: methodMatch as HttpMethod, ...(pathTerm ? { path: { contains: escapeLike(pathTerm), mode: "insensitive" } } : {}) }]
            : [{ id: { in: endpointRows.map((r) => r.id) } }],
        },
      ],
    },
    take: limit,
    orderBy: [{ deprecated: "asc" }, { path: "asc" }],
    select: {
      id: true, slug: true, method: true, path: true, summary: true, deprecated: true,
      group: { select: { slug: true, version: { select: { label: true, space: { select: { slug: true, title: true } } } } } },
    },
  });

  return {
    docs: ranked.map(({ d }) => ({
      kind: "doc" as const,
      id: d.id,
      title: d.title,
      status: d.status,
      project: d.space.title,
      excerpt: excerpt(d.summary ? `${d.summary} ${d.content}` : d.content, q),
      href: `/docs/${d.space.slug}/${d.slug}`,
      group: d.category?.title ?? d.space.title,
    })),
    endpoints: endpoints.map((e) => ({
      kind: "endpoint" as const,
      id: e.id,
      title: e.summary,
      method: e.method,
      path: e.path,
      deprecated: e.deprecated,
      project: e.group.version.space.title,
      href: `/docs/${e.group.version.space.slug}/api/${e.group.version.label}/${e.group.slug}/${e.slug}`,
    })),
  };
}

/** Records zero-result queries (used to find documentation gaps). */
export async function logEmptyQuery(query: string) {
  await db.searchQueryLog.create({ data: { query: query.trim().slice(0, 200), resultCount: 0 } });
}
