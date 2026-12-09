import { siteUrl } from "@/modules/blog/facts";
import { listPosts } from "@/modules/blog/queries";

export const dynamic = "force-dynamic";

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

export async function GET() {
  const base = siteUrl();
  const [posts] = await listPosts(1, 30);
  const items = posts
    .map((p) => `<item><title>${xml(p.title)}</title><link>${base}/tin-tuc/${p.slug}</link><guid>${base}/tin-tuc/${p.slug}</guid><pubDate>${p.publishedAt!.toUTCString()}</pubDate><description>${xml(p.description)}</description></item>`)
    .join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>IT Tool Hub – Tin tức</title><link>${base}/tin-tuc</link><description>Tin tức và hướng dẫn từ IT Tool Hub</description><language>vi</language>${items}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
}
