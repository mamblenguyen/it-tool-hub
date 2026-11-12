import Link from "next/link";
import { db } from "@/core/db";
import { memberSpaceIds } from "@/modules/docs/auth/access";
import { requireStaff } from "@/modules/docs/admin";
import { Badge } from "@/components/ui/form";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Phản hồi" };

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireStaff("feedback:read");
  const ids = await memberSpaceIds(user);
  const where = ids === "all" ? {} : { document: { spaceId: { in: ids } } };
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const size = 25;
  const [items, total] = await Promise.all([
    db.feedback.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, include: { document: { select: { id: true, title: true } } } }),
    db.feedback.count({ where }),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Phản hồi người đọc</h1>
      <ul className="divide-y rounded-xl border bg-card shadow-xs">
        {items.map((f) => (
          <li key={f.id} className="flex flex-wrap items-start gap-3 p-4 text-sm">
            <Badge tone={f.helpful ? "green" : "red"}>{f.helpful ? "Hữu ích" : "Chưa tốt"}</Badge>
            <div className="min-w-0 flex-1">
              <Link href={`/docs/manage/documents/${f.document.id}`} className="font-medium text-primary hover:underline">{f.document.title}</Link>
              {/* React escapes the comment text; it is never rendered as HTML */}
              {f.comment && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{f.comment}</p>}
            </div>
            <span className="text-xs text-muted-foreground">{formatDate(f.createdAt)}</span>
          </li>
        ))}
        {items.length === 0 && <li className="p-8 text-center text-muted-foreground">Chưa có phản hồi.</li>}
      </ul>
      <div className="flex gap-3 text-sm">
        {page > 1 && <Link className="text-primary" href={`?page=${page - 1}`}>← Trước</Link>}
        {page * size < total && <Link className="text-primary" href={`?page=${page + 1}`}>Sau →</Link>}
      </div>
    </div>
  );
}
