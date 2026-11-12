"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, CircleDot, FolderKanban, Loader2, Pencil, Plus, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { cn } from "@/core/utils";
import { ACTIVITY_VERB, type ActivityDTO, type ActivityFilter, type ActivityKind } from "../model";
import { getActivity } from "../actions";
import { useTasks } from "./tasks-provider";

const ICON: Record<ActivityKind, { icon: typeof Plus; tone: string }> = {
  "task.create": { icon: Plus, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  "task.update": { icon: Pencil, tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  "task.delete": { icon: Trash2, tone: "bg-destructive/15 text-destructive" },
  "task.status": { icon: CircleDot, tone: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  "task.reschedule": { icon: CalendarClock, tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  "task.join_request": { icon: UserPlus, tone: "bg-muted text-muted-foreground" },
  "task.join_approve": { icon: UserRoundCheck, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  "project.create": { icon: FolderKanban, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  "project.update": { icon: Pencil, tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  "project.join_request": { icon: UserPlus, tone: "bg-muted text-muted-foreground" },
  "project.join_approve": { icon: UserRoundCheck, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
};

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Hôm nay";
  if (d.toDateString() === yesterday.toDateString()) return "Hôm qua";
  return d.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
};

type Loaded = { key: string; items: ActivityDTO[]; more: boolean; error?: string };

/**
 * Dòng thời gian thay đổi. Tự tải lại khi dữ liệu của tool thay đổi (sau mỗi thao tác sửa / kéo thả).
 * `showProject`: hiện tên dự án cạnh mỗi dòng (dùng ở trang Lịch sử chung).
 */
export function ActivityFeed({ filter, showProject, compact }: { filter: ActivityFilter; showProject?: boolean; compact?: boolean }) {
  const { tasks, projects } = useTasks();
  const key = JSON.stringify(filter);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [extra, setExtra] = useState<{ key: string; items: ActivityDTO[]; more: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // first page: reload when the filter or the tool's data changes
  useEffect(() => {
    let alive = true;
    getActivity(JSON.parse(key) as ActivityFilter)
      .then((res) => {
        if (!alive) return;
        setLoaded(res.ok ? { key, ...res.data } : { key, items: [], more: false, error: res.error.message });
        setExtra(null);
      })
      .catch(() => alive && setLoaded({ key, items: [], more: false, error: "Không tải được lịch sử. Kiểm tra mạng rồi thử lại." }));
    return () => {
      alive = false;
    };
  }, [key, tasks, projects]);

  const current = loaded?.key === key ? loaded : null;
  const items = useMemo(() => [...(current?.items ?? []), ...(extra?.key === key ? extra.items : [])], [current, extra, key]);
  const more = extra?.key === key ? extra.more : current?.more;
  const projectName = (id: string | null) => (id ? projects.find((p) => p.id === id)?.name : undefined);

  const loadMore = async () => {
    const last = items[items.length - 1];
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await getActivity({ ...filter, before: last.createdAt });
      if (res.ok) setExtra((e) => ({ key, items: [...(e?.key === key ? e.items : []), ...res.data.items], more: res.data.more }));
    } finally {
      setLoadingMore(false);
    }
  };

  if (!current) return <p className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải lịch sử...</p>;
  if (current.error) return <p className="p-5 text-sm text-destructive">{current.error}</p>;
  if (!items.length) return <p className="p-8 text-center text-sm text-muted-foreground">Chưa có thay đổi nào.</p>;

  let lastDay = "";
  return (
    <div className={cn(compact ? "px-4 py-3" : "p-5")}>
      <ol className="relative space-y-1">
        {items.map((a) => {
          const day = dayLabel(a.createdAt);
          const header = day !== lastDay;
          lastDay = day;
          const { icon: Icon, tone } = ICON[a.kind] ?? ICON["task.update"];
          const project = showProject ? projectName(a.projectId) : undefined;
          return (
            <li key={a.id}>
              {header && <p className="sticky top-0 z-10 -mx-1 bg-popover/95 px-1 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground first:pt-0">{day}</p>}
              <div className="flex gap-3 rounded-lg px-1 py-2 hover:bg-muted/40">
                <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", tone)}><Icon className="size-3.5" /></span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="leading-6">
                    <strong className="font-medium">{a.actorName ?? (a.actorId ? "(tài khoản đã xóa)" : "Hệ thống")}</strong> <span className="text-muted-foreground">{ACTIVITY_VERB[a.kind]}</span>{" "}
                    <strong className="font-medium">{a.subject}</strong>
                    {project && <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">{project}</span>}
                  </p>
                  {a.changes.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-[13px]">
                      {a.changes.map((c) => (
                        <li key={c.field} className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
                          <span className="font-medium text-foreground/80">{c.label}:</span>
                          {c.from && <span className="line-through decoration-muted-foreground/60">{c.from}</span>}
                          {c.from && <ArrowRight className="size-3" />}
                          <span className={cn("text-foreground", !c.to && "italic text-muted-foreground")}>{c.to || "(trống)"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-0.5 text-[11px] text-muted-foreground" title={new Date(a.createdAt).toLocaleString("vi-VN")}>
                    {new Date(a.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {more && (
        <button type="button" onClick={loadMore} disabled={loadingMore} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-60">
          {loadingMore && <Loader2 className="size-4 animate-spin" />} Xem cũ hơn
        </button>
      )}
    </div>
  );
}
