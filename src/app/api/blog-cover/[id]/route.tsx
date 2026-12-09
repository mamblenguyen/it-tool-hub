import { db } from "@/core/db";
import { coverImage } from "@/modules/blog/cover";

export const dynamic = "force-dynamic";

/** Ảnh bìa của bài (xem khi duyệt trong sheet, trên trang Tin tức và làm ảnh chia sẻ). Địa chỉ chứa id khó đoán. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await db.post.findUnique({ where: { id: (await params).id }, select: { title: true, keyword: true, coverBg: true, coverMime: true } });
  if (!post) return new Response("Not found", { status: 404 });
  return coverImage(post.title, post.keyword, post.coverBg ? { bytes: post.coverBg, mime: post.coverMime || "image/jpeg" } : null);
}
