import type { Metadata } from "next";
import Link from "@/components/link";
import { listPosts, viDate } from "@/modules/blog/queries";
import { BlogShell } from "@/modules/blog/Shell";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 9;
type Props = { searchParams: Promise<{ trang?: string }> };
const pageOf = (v?: string) => Math.min(1000, Math.max(1, Math.floor(Number(v)) || 1));

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).trang);
  const title = page > 1 ? `Tin tức – trang ${page}` : "Tin tức, mẹo dùng công cụ hằng ngày";
  const description = "Hướng dẫn và mẹo dùng lịch âm, nhắc việc, sổ thu chi, xử lý giấy tờ và quản lý công việc với IT Tool Hub.";
  const url = page > 1 ? `/tin-tuc?trang=${page}` : "/tin-tuc";
  return { title, description, alternates: { canonical: url, types: { "application/rss+xml": "/tin-tuc/rss.xml" } }, openGraph: { title, description, url, type: "website", locale: "vi_VN" } };
}

export default async function BlogIndex({ searchParams }: Props) {
  const page = pageOf((await searchParams).trang);
  const [posts, total] = await listPosts(page, PAGE_SIZE);
  return (
    <BlogShell>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-3xl font-bold">Tin tức</h1>
        <p className="mt-2 text-muted-foreground">Hướng dẫn và mẹo dùng công cụ cho việc hằng ngày.</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id}>
              <article className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
                <Link href={`/tin-tuc/${p.slug}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa do chính máy chủ vẽ */}
                  <img src={`/api/blog-cover/${p.id}`} alt={p.title} width={1200} height={630} loading="lazy" className="aspect-[1200/630] w-full object-cover" />
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="font-semibold leading-snug"><Link href={`/tin-tuc/${p.slug}`} className="hover:text-primary">{p.title}</Link></h2>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{p.description}</p>
                  <time dateTime={p.publishedAt!.toISOString()} className="mt-3 text-xs text-muted-foreground">{viDate(p.publishedAt!)}</time>
                </div>
              </article>
            </li>
          ))}
        </ul>
        {posts.length === 0 && <p className="mt-8 text-muted-foreground">Chưa có bài viết nào.</p>}
        <nav className="mt-8 flex gap-4 text-sm" aria-label="Phân trang">
          {page > 1 && <Link rel="prev" className="text-primary" href={page === 2 ? "/tin-tuc" : `/tin-tuc?trang=${page - 1}`}>← Mới hơn</Link>}
          {page * PAGE_SIZE < total && <Link rel="next" className="text-primary" href={`/tin-tuc?trang=${page + 1}`}>Cũ hơn →</Link>}
        </nav>
      </main>
    </BlogShell>
  );
}
