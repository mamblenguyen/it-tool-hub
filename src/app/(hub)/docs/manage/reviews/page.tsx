import Link from "@/components/link";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { getSpaceRole } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { Badge } from "@/components/ui/form";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Hàng chờ review" };

type Row = { id: string; title: string; updatedAt: Date; status: string; currentVersion: number; space: { title: string }; author: { name: string } | null };

function Table({ rows, empty }: { rows: Row[]; empty: string }) {
  return (
    <ul className="divide-y rounded-xl border bg-card shadow-xs">
      {rows.map((d) => (
        <li key={d.id}>
          <Link href={`/docs/manage/documents/${d.id}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-muted">
            <span className="font-medium">{d.title}</span>
            <span className="text-sm text-muted-foreground">{d.space.title} · v{d.currentVersion}{d.author && ` · ${d.author.name}`}</span>
            {d.status === "CHANGES_REQUESTED" && <Badge tone="amber">Cần sửa</Badge>}
            {d.status === "APPROVED" && <Badge tone="green">Đã duyệt — chờ xuất bản</Badge>}
            <span className="ml-auto text-xs text-muted-foreground">{formatDate(d.updatedAt)}</span>
          </Link>
        </li>
      ))}
      {rows.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">{empty}</li>}
    </ul>
  );
}

export default async function ReviewQueue() {
  const user = await requireStaff();
  const projects = await myProjects(user);
  const roles = await Promise.all(projects.map((p) => getSpaceRole(user, p.id)));
  const reviewable = projects.filter((_, i) => can(roles[i], "content:review")).map((p) => p.id);
  const writable = projects.filter((_, i) => can(roles[i], "content:write")).map((p) => p.id);

  const select = { id: true, title: true, updatedAt: true, status: true, currentVersion: true, space: { select: { title: true } }, author: { select: { name: true } } } as const;
  const [toReview, mine] = await Promise.all([
    reviewable.length ? db.document.findMany({ where: { status: "IN_REVIEW", spaceId: { in: reviewable } }, orderBy: { updatedAt: "asc" }, select }) : [],
    writable.length ? db.document.findMany({ where: { authorId: user.id, status: { in: ["CHANGES_REQUESTED", "APPROVED"] }, spaceId: { in: writable } }, orderBy: { updatedAt: "desc" }, select }) : [],
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Hàng chờ review</h1>
      {reviewable.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Chờ bạn duyệt ({toReview.length})</h2>
          <Table rows={toReview} empty="Không có tài liệu nào đang chờ duyệt." />
        </section>
      )}
      {writable.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Tài liệu của bạn cần xử lý ({mine.length})</h2>
          <Table rows={mine} empty="Không có tài liệu nào cần xử lý." />
        </section>
      )}
      {reviewable.length === 0 && writable.length === 0 && <p className="text-muted-foreground">Bạn chưa thuộc dự án nào.</p>}
    </div>
  );
}
