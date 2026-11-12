import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select } from "@/components/ui/form";
import { memberSpaceIds } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { formatDate } from "@/core/utils";
import { listDocuments } from "@/modules/docs/services/documents";
import { STATUS_LABEL } from "@/modules/docs/services/review";
import type { DocStatus } from "@/generated/prisma/client";

export const metadata = { title: "Tài liệu" };

const TONE = { PUBLISHED: "green", APPROVED: "green", IN_REVIEW: "blue", CHANGES_REQUESTED: "amber", DRAFT: "muted", ARCHIVED: "muted" } as const;
const STATUSES = Object.keys(STATUS_LABEL) as DocStatus[];

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ space?: string; status?: string; q?: string; page?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const spaces = await myProjects(user);
  const chosen = spaces.find((s) => s.slug === sp.space);
  const status = STATUSES.find((s) => s === sp.status);
  // Documents of projects the user does not belong to are never listed.
  const scope = chosen ? [chosen.id] : ((await memberSpaceIds(user)) === "all" ? undefined : spaces.map((s) => s.id));
  const result = await listDocuments({ spaceIds: scope, status, q: sp.q?.slice(0, 100), page: Number(sp.page) || 1 });
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const qs = (page: number) => new URLSearchParams({ ...(sp.space ? { space: sp.space } : {}), ...(status ? { status } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(page) }).toString();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Tài liệu</h1>
        {user.role !== "REVIEWER" && <Button asChild><Link href={`/docs/manage/documents/new${chosen ? `?space=${chosen.slug}` : ""}`}><Plus className="size-4" /> Tạo tài liệu</Link></Button>}
      </div>

      <form className="flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={sp.q} placeholder="Tìm theo tiêu đề/slug" className="max-w-xs" />
        <Select name="space" defaultValue={sp.space ?? ""} className="w-44">
          <option value="">Tất cả dự án</option>
          {spaces.map((s) => <option key={s.id} value={s.slug}>{s.title}</option>)}
        </Select>
        <Select name="status" defaultValue={status ?? ""} className="w-44">
          <option value="">Mọi trạng thái</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
        <Button type="submit" variant="outline">Lọc</Button>
      </form>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Tiêu đề</th><th className="p-3">Dự án / Danh mục</th><th className="p-3">Trạng thái</th><th className="p-3">v</th><th className="p-3">Cập nhật</th></tr>
          </thead>
          <tbody>
            {result.items.map((d) => (
              <tr key={d.id} className="border-t hover:bg-muted/50">
                <td className="p-3"><Link href={`/docs/manage/documents/${d.id}`} className="font-medium text-primary hover:underline">{d.title}</Link><div className="text-xs text-muted-foreground">/{d.slug}</div></td>
                <td className="p-3 text-muted-foreground">{d.space.title}{d.category && ` / ${d.category.title}`}</td>
                <td className="p-3"><Badge tone={TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge></td>
                <td className="p-3">{d.currentVersion}</td>
                <td className="p-3 text-muted-foreground">{formatDate(d.updatedAt)}{d.author && <div className="text-xs">{d.author.name}</div>}</td>
              </tr>
            ))}
            {result.items.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Không có tài liệu nào.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{result.total} tài liệu · trang {result.page}/{pages}</span>
        <div className="flex gap-2">
          {result.page > 1 && <Button asChild variant="outline" size="sm"><Link href={`?${qs(result.page - 1)}`}>Trước</Link></Button>}
          {result.page < pages && <Button asChild variant="outline" size="sm"><Link href={`?${qs(result.page + 1)}`}>Sau</Link></Button>}
        </div>
      </div>
    </div>
  );
}
