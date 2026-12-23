import Link from "@/components/link";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { memberSpaceIds } from "@/modules/docs/auth/access";
import { myProjects, requireStaff } from "@/modules/docs/admin";
import { dashboardStats } from "@/modules/docs/services/api-reference";
import { formatDate } from "@/core/utils";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireStaff();
  const { denied } = await searchParams;
  const scope = await memberSpaceIds(user);
  const [s, recent, empty, projects] = await Promise.all([
    dashboardStats(scope),
    can(user.role, "audit:read")
      ? db.auditLog.findMany({ where: { tool: "docs", user: { workspaceId: user.workspaceId } }, orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { name: true } } } })
      : Promise.resolve([]),
    // Search terms are not tied to a project; they are collected for the internal workspace only.
    user.role === "ADMIN" && user.workspaceId === "internal"
      ? db.searchQueryLog.groupBy({ by: ["query"], _count: { query: true }, orderBy: { _count: { query: "desc" } }, take: 8 })
      : Promise.resolve([]),
    myProjects(user),
  ]);

  const cards = [
    { label: "Tài liệu", value: s.documents, sub: `${s.published} đã xuất bản · ${s.drafts} nháp`, href: "/docs/manage/documents" },
    { label: "Chờ duyệt", value: s.inReview, sub: "tài liệu đang review", href: "/docs/manage/reviews" },
    { label: "Danh mục", value: s.categories, href: "/docs/manage/structure" },
    { label: "Endpoint", value: s.endpoints, sub: `${s.groups} nhóm · ${s.deprecated} deprecated`, href: "/docs/manage/api" },
    { label: "Phản hồi", value: s.feedbackUp + s.feedbackDown, sub: `${s.feedbackUp} hữu ích · ${s.feedbackDown} chưa tốt`, href: "/docs/manage/feedback" },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Tổng quan</h1>
      {denied && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Bạn không có quyền truy cập trang đó.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="rounded-xl border bg-card shadow-xs p-5 hover:bg-muted">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-3xl font-bold">{c.value}</p>
            {c.sub && <p className="mt-1 text-xs text-muted-foreground">{c.sub}</p>}
          </Link>
        ))}
      </div>
      <section className="rounded-xl border bg-card shadow-xs p-5">
        <h2 className="font-semibold">Dự án của bạn</h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {projects.map((p) => <li key={p.id}><Link href={`/docs/${p.slug}`} className="rounded-md border px-3 py-1 hover:bg-muted">{p.title}{!p.isPublic && " 🔒"}</Link></li>)}
          {projects.length === 0 && <li className="text-muted-foreground">Bạn chưa được thêm vào dự án nào. Hãy liên hệ quản trị viên.</li>}
        </ul>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        {user.role === "ADMIN" && user.workspaceId === "internal" && <section className="rounded-xl border bg-card shadow-xs p-5">
          <h2 className="font-semibold">Tìm kiếm không có kết quả</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {empty.map((e) => <li key={e.query} className="flex justify-between"><span>{e.query}</span><span className="text-muted-foreground">{e._count.query}</span></li>)}
            {empty.length === 0 && <li className="text-muted-foreground">Chưa có dữ liệu.</li>}
          </ul>
        </section>}
        {can(user.role, "audit:read") && (
          <section className="rounded-xl border bg-card shadow-xs p-5">
            <h2 className="font-semibold">Hoạt động gần đây</h2>
            <ul className="mt-3 space-y-1 text-sm">
              {recent.map((a) => <li key={a.id} className="flex justify-between gap-2"><span className="truncate">{a.user?.name ?? "—"} · <code>{a.action}</code></span><span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.createdAt)}</span></li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
