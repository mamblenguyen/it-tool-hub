import Link from "@/components/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { viDate } from "@/modules/blog/queries";
import { Badge } from "@/components/ui/form";
import { PostForm } from "./PostForm";

export const metadata = { title: "Bài viết" };

export default async function PostsPage() {
  await requireSuperAdminPage("/admin/posts");
  const posts = await db.post.findMany({ orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, title: true, status: true, publishedAt: true, updatedAt: true, warnings: true } });
  const now = new Date();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bài viết trang Tin tức</h1>
        <p className="mt-1 text-sm text-muted-foreground">Bài do n8n soạn nằm ở đây dạng nháp. Xem trang công khai tại <Link href="/tin-tuc" className="text-primary underline">/tin-tuc</Link>.</p>
      </div>
      <ul className="divide-y rounded-xl border bg-card shadow-xs">
        {posts.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <span>
              <Link href={`/admin/posts/${p.id}`} className="font-medium hover:text-primary">{p.title}</Link>
              <span className="block text-xs text-muted-foreground">Sửa {viDate(p.updatedAt)}{p.warnings.length ? ` · ${p.warnings.length} điểm cần xem` : ""}</span>
            </span>
            <Badge tone={p.status === "DRAFT" ? "amber" : p.publishedAt! > now ? "blue" : "green"}>{p.status === "DRAFT" ? "Nháp" : p.publishedAt! > now ? `Hẹn ${viDate(p.publishedAt!)}` : "Đã đăng"}</Badge>
          </li>
        ))}
        {posts.length === 0 && <li className="p-4 text-sm text-muted-foreground">Chưa có bài nào.</li>}
      </ul>
      <details className="rounded-xl border bg-card p-5 shadow-xs">
        <summary className="cursor-pointer font-semibold">Tự viết một bài</summary>
        <div className="mt-4"><PostForm /></div>
      </details>
    </div>
  );
}
