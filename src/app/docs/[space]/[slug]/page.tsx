import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { flattenDocs, getNavTree, getPublishedDocument } from "@/modules/docs/services/documents";
import { viewerSpace } from "@/modules/docs/auth/access";
import { renderMarkdown } from "@/modules/docs/lib/markdown";
import { Toc } from "@/modules/docs/components/docs/toc";
import { Feedback } from "@/modules/docs/components/docs/feedback";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";
import { formatDate } from "@/core/utils";
import { safeUrl } from "@/core/url";
import { toStringArray } from "@/modules/docs/lib/validation";

const STATUS_TEXT: Record<string, string> = { DRAFT: "Bản nháp", IN_REVIEW: "Đang chờ duyệt", CHANGES_REQUESTED: "Cần chỉnh sửa theo nhận xét", APPROVED: "Đã duyệt, chưa xuất bản" };

type Props = { params: Promise<{ space: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space: spaceSlug, slug } = await params;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const doc = await getPublishedDocument(space.id, slug, isMember);
  if (!doc) return { title: "Không tìm thấy" };
  const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";
  const canonical = safeUrl(doc.canonicalUrl) ?? `${siteUrl}/docs/${space.slug}/${doc.slug}`;
  const description = doc.seoDescription ?? doc.summary ?? undefined;
  return {
    title: doc.seoTitle ?? doc.title,
    description,
    keywords: toStringArray(doc.tags),
    alternates: { canonical },
    // Internal projects and unpublished pages must never be indexed.
    robots: space.isPublic && doc.status === "PUBLISHED" ? undefined : { index: false, follow: false },
    openGraph: { title: doc.seoTitle ?? doc.title, description, type: "article", url: canonical, images: safeUrl(doc.ogImage) ? [safeUrl(doc.ogImage)!] : undefined },
  };
}

export default async function DocPage({ params }: Props) {
  const { space: spaceSlug, slug } = await params;
  const { space, role, isMember } = await viewerSpace(spaceSlug);
  const doc = await getPublishedDocument(space.id, slug, isMember);
  if (!doc) notFound();

  const [{ html, toc }, tree] = await Promise.all([renderMarkdown(doc.content), getNavTree(space.id, isMember)]);
  const flat = flattenDocs(tree);
  const idx = flat.findIndex((d) => d.id === doc.id);
  const prev = idx > 0 ? flat[idx - 1] : null;
  const next = idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null;

  const crumbs = [{ label: space.title, href: `/docs/${space.slug}` }];
  if (doc.category?.parent) crumbs.push({ label: doc.category.parent.title, href: "" });
  if (doc.category) crumbs.push({ label: doc.category.title, href: "" });
  crumbs.push({ label: doc.title, href: "" });

  return (
    <div className="flex gap-10">
      <article className="min-w-0 flex-1">
        {doc.status !== "PUBLISHED" && (
          <div role="status" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <strong>{STATUS_TEXT[doc.status] ?? doc.status}</strong>
            <span className="text-muted-foreground">— chỉ thành viên dự án nhìn thấy trang này.</span>
            {role && <Link href={`/docs/manage/documents/${doc.id}`} className="ml-auto text-primary hover:underline">{role === "REVIEWER" ? "Mở để review →" : "Mở trình soạn thảo →"}</Link>}
          </div>
        )}
        <Breadcrumbs items={crumbs} />
        <div className="doc-prose mt-4">
          {!/^#\s/.test(doc.content.trimStart()) && <h1>{doc.title}</h1>}
          {/* HTML is produced by renderMarkdown: raw HTML is dropped and the tree is sanitised. */}
          <div dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        <p className="mt-8 text-xs text-muted-foreground">Cập nhật lần cuối: {formatDate(doc.updatedAt)}</p>
        {doc.status === "PUBLISHED" && <div className="mt-6 border-t pt-6"><Feedback documentId={doc.id} /></div>}
        <nav aria-label="Điều hướng trang" className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
          {prev ? (
            <Link href={`/docs/${space.slug}/${prev.slug}`} className="rounded-lg border p-4 hover:bg-muted">
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><ChevronLeft className="size-3" /> Trước</span>
              <span className="font-medium">{prev.title}</span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/docs/${space.slug}/${next.slug}`} className="rounded-lg border p-4 text-right hover:bg-muted">
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Tiếp <ChevronRight className="size-3" /></span>
              <span className="font-medium">{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
      <aside className="sticky top-20 hidden h-fit w-56 shrink-0 xl:block"><Toc items={toc} /></aside>
    </div>
  );
}
