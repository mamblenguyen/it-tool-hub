import "server-only";
import { db } from "@/core/db";
import type { DocStatus, HttpMethod, Prisma } from "@/generated/prisma/client";

export type SearchHit =
  | { kind: "doc"; id: string; title: string; excerpt: string; href: string; group: string; status: DocStatus; project: string }
  | { kind: "endpoint"; id: string; title: string; method: HttpMethod; path: string; href: string; deprecated: boolean; project: string };

export type SearchResults = { docs: Extract<SearchHit, { kind: "doc" }>[]; endpoints: Extract<SearchHit, { kind: "endpoint" }>[] };

/** Which non-public content the caller may see: every project ("all"), or only the listed ones. */
export type SearchScope = string[] | "all";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const MEMBER_STATUSES: DocStatus[] = ["PUBLISHED", "DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"];

function excerpt(content: string, q: string): string {
  const flat = content.replace(/```[\s\S]*?```/g, " ").replace(/[#>*_`|-]+/g, " ").replace(/\s+/g, " ").trim();
  const i = flat.toLowerCase().indexOf(q.toLowerCase());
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
export async function search(rawQuery: string, opts: { scope: SearchScope; limit?: number }): Promise<SearchResults> {
  const q = rawQuery.trim().slice(0, 100);
  if (q.length < 2) return { docs: [], endpoints: [] };
  const limit = opts.limit ?? 8;
  // Prisma's `contains` does not escape LIKE wildcards, so user-typed % and _ would match everything
  // (backslash is the default escape character of LIKE / ILIKE in PostgreSQL).
  const like = escapeLike(q);

  // Tags live in a JSON column: find candidate ids by LIKE over the serialised array.
  // Visibility is applied by the Prisma query below, not here.
  const tagRows = await db.$queryRaw<{ id: string }[]>`
    SELECT d.id FROM "Document" d
    WHERE lower(d.tags::text) LIKE ${`%${escapeLike(q.toLowerCase())}%`}
    LIMIT 50`;

  const docVisibility: Prisma.DocumentWhereInput =
    opts.scope === "all"
      ? { status: { in: MEMBER_STATUSES } }
      : { OR: [{ status: "PUBLISHED", space: { isPublic: true } }, { spaceId: { in: opts.scope }, status: { in: MEMBER_STATUSES } }] };

  const docs = await db.document.findMany({
    where: {
      AND: [
        docVisibility,
        { OR: [{ title: { contains: like, mode: "insensitive" } }, { summary: { contains: like, mode: "insensitive" } }, { content: { contains: like, mode: "insensitive" } }, { id: { in: tagRows.map((r) => r.id) } }] },
      ],
    },
    take: 40,
    select: { id: true, title: true, slug: true, summary: true, content: true, status: true, space: { select: { slug: true, title: true } }, category: { select: { title: true } } },
  });

  const ql = q.toLowerCase();
  const ranked = docs
    .map((d) => ({ d, score: d.title.toLowerCase() === ql ? 3 : d.title.toLowerCase().includes(ql) ? 2 : 1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const methodMatch = METHODS.find((m) => m === q.toUpperCase().split(/\s+/)[0]);
  const pathTerm = methodMatch ? q.slice(methodMatch.length).trim() : q;
  const endpointVisibility: Prisma.EndpointWhereInput =
    opts.scope === "all"
      ? {}
      : { OR: [{ published: true, group: { version: { space: { isPublic: true } } } }, { group: { version: { spaceId: { in: opts.scope } } } }] };

  const endpoints = await db.endpoint.findMany({
    where: {
      AND: [
        endpointVisibility,
        {
          OR: methodMatch
            ? [{ method: methodMatch as HttpMethod, ...(pathTerm ? { path: { contains: escapeLike(pathTerm), mode: "insensitive" } } : {}) }]
            : [{ path: { contains: like, mode: "insensitive" } }, { summary: { contains: like, mode: "insensitive" } }, { operationId: { contains: like, mode: "insensitive" } }],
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
