import type { Prisma } from "@/generated/prisma/client";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type EndpointFilter = {
  q: string;
  method: string;
  status: "" | "published" | "hidden" | "deprecated" | "active";
  dateField: "updatedAt" | "createdAt";
  from: string;
  to: string;
  group: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Reads the filter from URL search params, discarding anything malformed. */
export function parseEndpointFilter(sp: Record<string, string | string[] | undefined>): EndpointFilter {
  const method = one(sp.method).toUpperCase();
  const status = one(sp.status);
  return {
    q: one(sp.q).trim().slice(0, 100),
    method: (METHODS as readonly string[]).includes(method) ? method : "",
    status: status === "published" || status === "hidden" || status === "deprecated" || status === "active" ? status : "",
    dateField: one(sp.dateField) === "createdAt" ? "createdAt" : "updatedAt",
    from: DATE_RE.test(one(sp.from)) ? one(sp.from) : "",
    to: DATE_RE.test(one(sp.to)) ? one(sp.to) : "",
    group: one(sp.group),
  };
}

export function isFiltering(f: EndpointFilter): boolean {
  return Boolean(f.q || f.method || f.status || f.from || f.to || f.group);
}

// Dates are entered as calendar days in Vietnam time (UTC+7), "to" is inclusive.
const startOf = (d: string) => new Date(`${d}T00:00:00+07:00`);
const endOf = (d: string) => new Date(new Date(`${d}T00:00:00+07:00`).getTime() + 24 * 3600 * 1000);

export function buildEndpointWhere(f: EndpointFilter): Prisma.EndpointWhereInput {
  const where: Prisma.EndpointWhereInput = {};
  if (f.q) {
    where.OR = [
      { summary: { contains: f.q, mode: "insensitive" } },
      { path: { contains: f.q, mode: "insensitive" } },
      { operationId: { contains: f.q, mode: "insensitive" } },
    ];
  }
  if (f.method) where.method = f.method as (typeof METHODS)[number];
  if (f.status === "published") where.published = true;
  if (f.status === "hidden") where.published = false;
  if (f.status === "deprecated") where.deprecated = true;
  if (f.status === "active") where.deprecated = false;
  if (f.from || f.to) {
    where[f.dateField] = { ...(f.from && { gte: startOf(f.from) }), ...(f.to && { lt: endOf(f.to) }) };
  }
  return where;
}
