"use client";

import { useMemo } from "react";
import Link from "@/components/link";
import { ArrowRight, CheckSquare, Clock, ShieldCheck, TriangleAlert, Zap } from "lucide-react";
import { cn } from "@/core/utils";
import {
  PROJECT_STATUS_LABELS,
  STATUS_DOT,
  STATUS_LABELS,
  STATUS_ORDER,
  STATUS_PILL,
  UNASSIGNED_LABEL,
  daysUntilDue,
  formatDate,
  formatRelative,
  isOverdue,
} from "@/modules/tasks/model";
import { useTasks } from "@/modules/tasks/components/tasks-provider";

const panel = "rounded-xl border bg-card p-5 shadow-xs";

function Header({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="font-semibold">{title}</h2>
      <Link href={href} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        {label} <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}

const dueLabel = (d: number) => (d < 0 ? `Quá hạn ${-d} ngày` : d === 0 ? "Hôm nay" : d === 1 ? "Ngày mai" : `Còn ${d} ngày`);

export default function TasksOverview() {
  const { tasks, projects, person, viewer } = useTasks();

  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === "DONE").length;
    const active = tasks.filter((t) => t.status === "IN_PROGRESS" || t.status === "REVIEW").length;
    const overdue = tasks.filter(isOverdue).length;
    const mine = tasks.filter((t) => t.assigneeId === viewer.id && t.status !== "DONE").length;
    return [
      { label: "Tổng công việc", value: total, note: `${tasks.filter((t) => t.status === "TODO").length} việc chưa bắt đầu`, icon: CheckSquare, color: "text-cyan-600 dark:text-cyan-300" },
      { label: "Đang thực hiện", value: active, note: "Gồm Đang làm và Chờ duyệt", icon: Zap, color: "text-violet-600 dark:text-violet-300" },
      { label: "Đã hoàn thành", value: done, note: `${total ? Math.round((done / total) * 100) : 0}% tổng số`, icon: ShieldCheck, color: "text-emerald-600 dark:text-emerald-300" },
      { label: "Quá hạn", value: overdue, note: `${mine} việc của bạn chưa xong`, icon: TriangleAlert, color: overdue ? "text-destructive" : "text-muted-foreground" },
    ];
  }, [tasks, viewer.id]);

  const upcoming = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== "DONE")
        .map((t) => ({ t, d: daysUntilDue(t) }))
        .filter((x): x is { t: (typeof tasks)[number]; d: number } => x.d !== null && x.d <= 7)
        .sort((a, b) => a.d - b.d)
        .slice(0, 6),
    [tasks],
  );
  const recent = useMemo(() => [...tasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6), [tasks]);
  const breakdown = STATUS_ORDER.map((s) => {
    const n = tasks.filter((t) => t.status === s).length;
    return { s, n, pct: tasks.length ? Math.round((n / tasks.length) * 100) : 0 };
  });

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, note, icon: Icon, color }) => (
          <div key={label} className={panel}>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className={cn("rounded-lg bg-muted p-2", color)}><Icon className="size-4" /></span>
            </div>
            <p className="mt-3 text-3xl font-bold">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className={panel}>
          <Header title="Sắp đến hạn (7 ngày)" href="/tasks/calendar" label="Xem lịch" />
          {upcoming.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Không có công việc nào đến hạn trong 7 ngày tới.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map(({ t, d }) => (
                <li key={t.id}>
                  <Link href={`/tasks/board?edit=${t.id}`} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 hover:bg-muted/50">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[t.status])} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{t.title}</span>
                        <span className="text-xs text-muted-foreground">{person(t.assigneeId)?.name ?? UNASSIGNED_LABEL} · Hạn {formatDate(t.dueDate)}</span>
                      </span>
                    </span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold", d < 0 ? "bg-destructive/15 text-destructive" : d <= 1 ? "bg-amber-500/15 text-amber-800 dark:text-amber-200" : "bg-muted text-muted-foreground")}>
                      <Clock className="mr-1 inline size-3" /> {dueLabel(d)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={panel}>
          <Header title="Phân bổ trạng thái" href="/tasks/analytics" label="Xem thống kê" />
          <div className="space-y-4">
            {breakdown.map(({ s, n, pct }) => (
              <div key={s}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span>{STATUS_LABELS[s]}</span>
                  <span className="text-muted-foreground">{n} việc · {pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", STATUS_DOT[s])} style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        <div className={panel}>
          <Header title="Dự án" href="/tasks/projects" label="Tất cả dự án" />
          {projects.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa có dự án nào.</p>
          ) : (
            <ul className="space-y-2">
              {projects.slice(0, 4).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-xs font-bold text-accent-foreground">{p.name.slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      <span className="text-xs text-muted-foreground">{p.members.filter((m) => m.state === "APPROVED").length} thành viên</span>
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">{PROJECT_STATUS_LABELS[p.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={panel}>
          <Header title="Cập nhật gần đây" href="/tasks/board" label="Tất cả công việc" />
          {recent.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa có hoạt động nào.</p>
          ) : (
            <ul className="space-y-2">
              {recent.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{t.title}</span>
                    <span className="text-xs text-muted-foreground">{person(t.assigneeId)?.name ?? UNASSIGNED_LABEL} · {formatRelative(t.updatedAt)}</span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1", STATUS_PILL[t.status])}>{STATUS_LABELS[t.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
