import type { Metadata } from "next";
import Link from "@/components/link";
import { ArrowRight } from "lucide-react";
import { db } from "@/core/db";
import { viewerSpace } from "@/modules/docs/auth/access";
import { resolveApiVersion } from "@/modules/docs/services/api-reference";

type Props = { params: Promise<{ space: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space } = await viewerSpace((await params).space);
  return { title: space.title, description: space.description ?? undefined, alternates: { canonical: `/docs/${space.slug}` }, robots: space.isPublic ? undefined : { index: false, follow: false } };
}

export default async function SpaceHome({ params }: Props) {
  const { space, isMember } = await viewerSpace((await params).space);
  const [categories, { current }] = await Promise.all([
    db.category.findMany({
      where: { spaceId: space.id, parentId: null },
      orderBy: [{ position: "asc" }, { title: "asc" }],
      include: { documents: { where: { status: isMember ? { in: ["PUBLISHED", "DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"] } : "PUBLISHED" }, orderBy: [{ position: "asc" }], select: { id: true, title: true, slug: true, summary: true }, take: 6 } },
    }),
    resolveApiVersion(space.id),
  ]);

  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold tracking-tight">{space.title}</h1>
      {space.description && <p className="mt-3 text-lg text-muted-foreground">{space.description}</p>}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {current && (
          <Link href={`/docs/${space.slug}/api/${current.label}`} className="group rounded-xl border bg-accent/50 p-5 hover:bg-accent">
            <h2 className="flex items-center justify-between text-lg font-semibold">API Reference <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></h2>
            <p className="mt-1 text-sm text-muted-foreground">Danh sách endpoint, tham số, ví dụ code cho {current.label}.</p>
          </Link>
        )}
        {categories.filter((c) => c.documents.length > 0).map((c) => (
          <section key={c.id} className="rounded-xl border p-5">
            <h2 className="text-lg font-semibold">{c.title}</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {c.documents.map((d) => (
                <li key={d.id}>
                  <Link href={`/docs/${space.slug}/${d.slug}`} className="text-primary hover:underline">{d.title}</Link>
                  {d.summary && <span className="text-muted-foreground"> — {d.summary}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
