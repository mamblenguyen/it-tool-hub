import { CALCULATORS } from "@/modules/calculators/CalculatorPage";
import type { MetadataRoute } from "next";
import { db } from "@/core/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const [spaces, docs, groups, posts] = await Promise.all([
    // only the platform owner's public documentation is advertised to search engines
    db.space.findMany({ where: { isPublic: true, workspaceId: "internal" }, select: { slug: true, updatedAt: true } }),
    db.document.findMany({ where: { status: "PUBLISHED", space: { isPublic: true, workspaceId: "internal" } }, select: { slug: true, updatedAt: true, space: { select: { slug: true } } } }),
    db.apiGroup.findMany({ where: { version: { space: { isPublic: true, workspaceId: "internal" } } }, select: { slug: true, version: { select: { label: true, space: { select: { slug: true } } } } } }),
    db.post.findMany({ where: { status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    ...posts.map((p) => ({ url: `${base}/tin-tuc/${p.slug}`, lastModified: p.updatedAt })),
    ...["", "/tin-tuc", "/thu", "/pricing", "/tinh", ...CALCULATORS.map((c) => c.href)].map((p) => ({ url: `${base}${p}` })),
    ...spaces.map((s) => ({ url: `${base}/docs/${s.slug}`, lastModified: s.updatedAt })),
    ...docs.map((d) => ({ url: `${base}/docs/${d.space.slug}/${d.slug}`, lastModified: d.updatedAt })),
    ...groups.map((g) => ({ url: `${base}/docs/${g.version.space.slug}/api/${g.version.label}/${g.slug}` })),
  ];
}
