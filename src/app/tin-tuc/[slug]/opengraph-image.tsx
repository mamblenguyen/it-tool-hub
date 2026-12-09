import { findPost } from "@/modules/blog/queries";
import { COVER_SIZE, coverImage } from "@/modules/blog/cover";

export const size = COVER_SIZE;
export const contentType = "image/png";
export const alt = "Ảnh bìa bài viết";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await findPost((await params).slug);
  return coverImage(post?.title ?? "IT Tool Hub", post?.keyword ?? "", post?.coverBg ? { bytes: post.coverBg, mime: post.coverMime || "image/jpeg" } : null);
}
