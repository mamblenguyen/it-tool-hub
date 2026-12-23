import Link from "@/components/link";
import { notFound } from "next/navigation";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { deletePost } from "@/modules/blog/actions";
import { ConfirmButton } from "@/components/ui/action-form";
import { PostForm } from "../PostForm";

export const metadata = { title: "Sửa bài viết" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSuperAdminPage(`/admin/posts/${id}`);
  const post = await db.post.findUnique({ where: { id }, omit: { coverBg: true } });
  if (!post) notFound();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/posts" className="text-sm text-primary">← Danh sách bài</Link>
        <ConfirmButton variant="destructive" label="Xóa bài" confirm={`Xóa bài “${post.title}”?`} redirectTo="/admin/posts" action={deletePost.bind(null, post.id)} />
      </div>
      {post.warnings.length > 0 && (
        <ul className="list-disc rounded-md border border-amber-500/40 bg-amber-500/10 py-3 pl-8 pr-3 text-sm">
          {post.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa do chính máy chủ vẽ */}
      <img src={`/api/blog-cover/${post.id}`} alt="Ảnh bìa" width={600} height={315} className="max-w-full rounded-lg border" />
      <div className="rounded-xl border bg-card p-5 shadow-xs"><PostForm post={post} /></div>
    </div>
  );
}
