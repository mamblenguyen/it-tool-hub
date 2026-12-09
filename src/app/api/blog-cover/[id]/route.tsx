import { db } from "@/core/db";
import { coverImage } from "@/modules/blog/cover";

export const dynamic = "force-dynamic";

/** Ảnh bìa của bản nháp (để xem trong sheet khi duyệt). Địa chỉ chứa id khó đoán. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await db.post.findUnique({ where: { id: (await params).id }, select: { title: true, keyword: true } });
  if (!post) return new Response("Not found", { status: 404 });
  return coverImage(post.title, post.keyword);
}
