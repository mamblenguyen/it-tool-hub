import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { db } from "@/core/db";
import { renderMarkdown } from "@/modules/docs/lib/markdown";
import { siteUrl } from "@/modules/blog/facts";
import { findPost, viDate, visible } from "@/modules/blog/queries";
import { BlogShell } from "@/modules/blog/Shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await findPost((await params).slug);
  if (!post) return { title: "Không tìm thấy bài viết", robots: { index: false } };
  const url = `/tin-tuc/${post.slug}`;
  return {
    title: post.title,
    description: post.description,
    keywords: post.keyword ? [post.keyword] : undefined,
    alternates: { canonical: url },
    openGraph: { title: post.title, description: post.description, url, type: "article", locale: "vi_VN", siteName: "IT Tool Hub", publishedTime: post.publishedAt!.toISOString(), modifiedTime: post.updatedAt.toISOString() },
    twitter: { card: "summary_large_image", title: post.title, description: post.description },
  };
}

/** JSON-LD an toàn trong thẻ script: "<" được mã hóa nên nội dung bài không đóng thẻ sớm được. */
const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;

export default async function PostPage({ params }: Props) {
  const post = await findPost((await params).slug);
  if (!post) notFound();
  const [{ html, toc }, related] = await Promise.all([
    renderMarkdown(post.content),
    db.post.findMany({ where: { ...visible(), id: { not: post.id } }, orderBy: { publishedAt: "desc" }, take: 3, select: { slug: true, title: true } }),
  ]);
  const base = siteUrl();
  const url = `${base}/tin-tuc/${post.slug}`;

  return (
    <BlogShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "BlogPosting", headline: post.title, description: post.description, image: `${base}/api/blog-cover/${post.id}`, datePublished: post.publishedAt!.toISOString(), dateModified: post.updatedAt.toISOString(), mainEntityOfPage: url, inLanguage: "vi", author: { "@type": "Organization", name: "IT Tool Hub", url: base }, publisher: { "@type": "Organization", name: "IT Tool Hub", logo: { "@type": "ImageObject", url: `${base}/icons/icon-192.png` } } },
            { "@type": "BreadcrumbList", itemListElement: [["Trang chủ", base], ["Tin tức", `${base}/tin-tuc`], [post.title, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
          ],
        }}
      />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
          <Link href="/" className="hover:underline">Trang chủ</Link> › <Link href="/tin-tuc" className="hover:underline">Tin tức</Link>
        </nav>
        <article>
          <h1 className="mt-3 text-3xl font-bold leading-tight">{post.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            <time dateTime={post.publishedAt!.toISOString()}>{viDate(post.publishedAt!)}</time>
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa do chính máy chủ vẽ */}
          <img src={`/api/blog-cover/${post.id}`} alt={post.title} width={1200} height={630} className="mt-5 aspect-[1200/630] w-full rounded-xl border" />
          {toc.length > 2 && (
            <nav aria-label="Mục lục" className="mt-6 rounded-xl border bg-card p-4 text-sm">
              <p className="font-semibold">Nội dung bài viết</p>
              <ul className="mt-2 space-y-1">
                {toc.map((t) => <li key={t.id} className={t.depth === 3 ? "pl-4" : ""}><a href={`#${t.id}`} className="text-primary hover:underline">{t.text}</a></li>)}
              </ul>
            </nav>
          )}
          {/* renderMarkdown đã lọc sạch HTML (rehype-sanitize) */}
          <div className="doc-prose mt-6" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
        {related.length > 0 && (
          <aside className="mt-12 border-t pt-6">
            <h2 className="font-semibold">Bài liên quan</h2>
            <ul className="mt-3 space-y-2">
              {related.map((r) => <li key={r.slug}><Link href={`/tin-tuc/${r.slug}`} className="text-primary hover:underline">{r.title}</Link></li>)}
            </ul>
          </aside>
        )}
      </main>
    </BlogShell>
  );
}
