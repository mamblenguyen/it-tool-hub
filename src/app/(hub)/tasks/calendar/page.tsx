"use client";

import { useMemo, useState } from "react";
import Link from "@/components/link";
import { CalendarX2, ChevronLeft, ChevronRight, GripVertical, History, Inbox, Pencil } from "lucide-react";
import { cn } from "@/core/utils";
import {
  MONTH_LABELS,
  PRIORITY_LABELS,
  PRIORITY_PILL,
  STATUS_DOT,
  STATUS_LABELS,
  STATUS_PILL,
  UNASSIGNED_LABEL,
  WEEKDAY_LABELS,
  canEditTask,
  dateKey,
  formatDate,
  formatDayMonth,
  formatTimeline,
  isOverdue,
  todayKey,
  type TaskDTO,
} from "@/modules/tasks/model";
import { rescheduleTask } from "@/modules/tasks/actions";
import { useTasks } from "@/modules/tasks/components/tasks-provider";
import { Modal } from "@/modules/tasks/components/modal";
import { ActivityFeed } from "@/modules/tasks/components/activity-feed";
import { Avatar } from "@/modules/tasks/components/avatar";

const MAX_CHIPS = 4;
/** drop target id for the "no due date" tray */
const NO_DATE = "none";

export default function CalendarPage() {
  const { tasks, projects, search, person, viewer, mutate, patchTasks, notify } = useTasks();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [projectFilter, setProjectFilter] = useState("all");
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(true);
  const today = todayKey();

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        (projectFilter === "all" || t.projectId === projectFilter) &&
        (!q || `${t.title} ${person(t.assigneeId)?.name ?? ""}`.toLowerCase().includes(q)),
    );
  }, [tasks, search, person, projectFilter]);

  const byDay = useMemo(() => {
    const m = new Map<string, TaskDTO[]>();
    for (const t of visible) if (t.dueDate) m.set(t.dueDate, [...(m.get(t.dueDate) ?? []), t]);
    return m;
  }, [visible]);
  const undated = visible.filter((t) => !t.dueDate && t.status !== "DONE");

  // Monday-first grid covering the whole month
  const cells = useMemo(() => {
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const count = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(year, month, i - offset + 1);
      return { key: dateKey(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: d.getMonth() === month, weekend: i % 7 >= 5 };
    });
  }, [year, month]);

  const shift = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  /** Changes the due date right away on screen, then saves it (the server answer replaces the optimistic change). */
  const reschedule = (id: string, due: string) => {
    const task = tasks.find((t) => t.id === id);
    if (!task || (task.dueDate ?? "") === due) return;
    if (!canEditTask(viewer, task)) {
      notify("Bạn cần được duyệt tham gia trước khi sửa công việc này.", "error");
      return;
    }
    patchTasks((all) => all.map((t) => (t.id === id ? { ...t, dueDate: due || null } : t)));
    void mutate(() => rescheduleTask(id, due), due ? `Đã dời hạn chót “${task.title}” sang ${formatDate(due)}` : `Đã bỏ hạn chót của “${task.title}”`);
  };

  const dropProps = (target: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== target) setOver(target);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === target ? null : o));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain") || dragging;
      setOver(null);
      setDragging(null);
      if (id) reschedule(id, target === NO_DATE ? "" : target);
    },
  });

  const chip = (t: TaskDTO, size: "sm" | "md" = "sm") => {
    const editable = canEditTask(viewer, t);
    return (
      <button
        key={t.id}
        type="button"
        draggable={editable}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", t.id);
          e.dataTransfer.effectAllowed = "move";
          setDragging(t.id);
        }}
        onDragEnd={() => {
          setDragging(null);
          setOver(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          setOpenTask(t.id);
        }}
        title={`${t.title}${editable ? " — kéo sang ngày khác để đổi hạn chót" : ""}`}
        className={cn(
          "group/chip flex w-full items-center gap-1.5 truncate rounded-md border text-left transition",
          size === "sm" ? "px-1.5 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs",
          isOverdue(t) ? "border-destructive/30 bg-destructive/10 text-destructive" : t.status === "DONE" ? "border-transparent bg-muted/60 text-muted-foreground line-through" : "border-border/60 bg-background hover:border-ring/50",
          editable && "cursor-grab active:cursor-grabbing",
          dragging === t.id && "opacity-40",
        )}
      >
        {editable && <GripVertical className="-ml-0.5 size-3 shrink-0 opacity-0 transition group-hover/chip:opacity-50" />}
        <span className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[t.status])} />
        <span className="truncate">{t.title}</span>
      </button>
    );
  };

  const inMonth = cells.filter((c) => c.inMonth).reduce((n, c) => n + (byDay.get(c.key)?.length ?? 0), 0);
  const task = openTask ? tasks.find((t) => t.id === openTask) : undefined;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Tháng trước" onClick={() => shift(-1)} className="rounded-md border p-2 hover:bg-muted"><ChevronLeft className="size-4" /></button>
        <h2 className="min-w-[150px] text-center text-lg font-semibold">{MONTH_LABELS[month]}, {year}</h2>
        <button type="button" aria-label="Tháng sau" onClick={() => shift(1)} className="rounded-md border p-2 hover:bg-muted"><ChevronRight className="size-4" /></button>
        <button
          type="button"
          onClick={() => {
            setYear(now.getFullYear());
            setMonth(now.getMonth());
          }}
          className="ml-1 rounded-md bg-muted px-3 py-1.5 text-sm hover:bg-accent"
        >
          Hôm nay
        </button>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Lọc theo dự án" className="ml-2 h-9 rounded-md border bg-background px-3 text-sm outline-none focus:border-ring">
          <option value="all">Tất cả dự án</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <p className="ml-auto text-xs text-muted-foreground">
          {inMonth} việc đến hạn trong tháng<span className="hidden sm:inline"> · kéo thả công việc sang ngày khác để đổi hạn chót</span>
        </p>
      </div>

      {/* tasks without a due date: drag them onto a day; drop a task here to remove its due date */}
      <div
        {...dropProps(NO_DATE)}
        className={cn("rounded-xl border bg-card px-3 py-2 shadow-xs transition", over === NO_DATE && "border-primary bg-primary/[0.06] ring-2 ring-primary/20")}
      >
        <button type="button" onClick={() => setTrayOpen((o) => !o)} className="flex w-full items-center gap-2 text-left text-sm">
          <Inbox className="size-4 text-muted-foreground" />
          <span className="font-medium">Chưa có hạn chót</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{undated.length}</span>
          <span className="ml-auto text-xs text-muted-foreground">{dragging ? "Thả vào đây để bỏ hạn chót" : trayOpen ? "Thu gọn" : "Mở"}</span>
        </button>
        {trayOpen && (
          <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pb-1">
            {undated.length ? undated.map((t) => <div key={t.id} className="w-56 max-w-full">{chip(t, "md")}</div>) : <p className="text-xs text-muted-foreground">Mọi công việc chưa xong đều đã có hạn chót.</p>}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {WEEKDAY_LABELS.map((d) => <div key={d} className="py-2.5">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((c) => {
            const list = byDay.get(c.key) ?? [];
            const isOver = over === c.key;
            return (
              <div
                key={c.key}
                role="button"
                tabIndex={0}
                aria-label={`${formatDate(c.key)}: ${list.length} công việc`}
                onClick={() => setOpenDay(c.key)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  setOpenDay(c.key);
                }}
                {...dropProps(c.key)}
                className={cn(
                  "group flex min-h-[128px] min-w-0 cursor-pointer flex-col gap-1 border-b border-r p-1.5 text-left transition [&:nth-child(7n)]:border-r-0",
                  !c.inMonth && "bg-muted/30",
                  c.weekend && c.inMonth && "bg-muted/15",
                  isOver ? "bg-primary/10 ring-2 ring-inset ring-primary" : "hover:bg-muted/40",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("inline-grid size-6 place-items-center rounded-full text-xs font-semibold", c.key === today ? "bg-primary text-primary-foreground" : !c.inMonth && "text-muted-foreground/60")}>{c.day}</span>
                  {list.length > 0 && <span className="text-[10px] text-muted-foreground opacity-0 transition group-hover:opacity-100">{list.length} việc</span>}
                </div>
                <div className={cn("min-w-0 space-y-1", !c.inMonth && "opacity-60")}>
                  {list.slice(0, MAX_CHIPS).map((t) => chip(t))}
                  {list.length > MAX_CHIPS && <span className="block px-1 text-[11px] font-medium text-muted-foreground">+{list.length - MAX_CHIPS} việc khác</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {openDay && !task && (
        <Modal title={`Hạn chót ${formatDate(openDay)}`} subtitle={new Date(`${openDay}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long" })} onClose={() => setOpenDay(null)}>
          <div className="space-y-2 p-5">
            {(byDay.get(openDay) ?? []).length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Không có công việc nào đến hạn ngày này.</p>
            ) : (
              (byDay.get(openDay) ?? []).map((t) => (
                <button key={t.id} type="button" onClick={() => setOpenTask(t.id)} className="block w-full rounded-lg border p-3 text-left transition hover:bg-muted/50">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">{t.title}</span>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1", STATUS_PILL[t.status])}>{STATUS_LABELS[t.status]}</span>
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Phụ trách: {person(t.assigneeId)?.name ?? UNASSIGNED_LABEL}
                    {` · ${projects.find((p) => p.id === t.projectId)?.name ?? ""}`}
                  </span>
                  {isOverdue(t) && <span className="mt-1 block text-xs font-medium text-destructive">Đã quá hạn</span>}
                </button>
              ))
            )}
          </div>
        </Modal>
      )}

      {task && <TaskDetail task={task} onClose={() => { setOpenTask(null); setOpenDay(null); }} onBack={openDay ? () => setOpenTask(null) : undefined} onReschedule={reschedule} />}
    </section>
  );
}

function TaskDetail({ task: t, onClose, onBack, onReschedule }: { task: TaskDTO; onClose: () => void; onBack?: () => void; onReschedule: (id: string, due: string) => void }) {
  const { viewer, person, projects } = useTasks();
  const [tab, setTab] = useState<"info" | "history">("info");
  const editable = canEditTask(viewer, t);
  const assignee = person(t.assigneeId);
  const project = projects.find((p) => p.id === t.projectId);

  return (
    <Modal
      size="lg"
      title={t.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          {onBack && <button type="button" onClick={onBack} className="text-primary hover:underline">← Các việc trong ngày</button>}
          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1", STATUS_PILL[t.status])}>{STATUS_LABELS[t.status]}</span>
          {project && <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">{project.name}</span>}
        </span>
      }
      onClose={onClose}
    >
      <div className="flex gap-1 border-b px-5 pt-2">
        {(["info", "history"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cn("-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm", tab === k ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {k === "history" && <History className="size-3.5" />} {k === "info" ? "Thông tin" : "Lịch sử thay đổi"}
          </button>
        ))}
      </div>
      {tab === "history" ? (
        <ActivityFeed filter={{ taskId: t.id }} compact />
      ) : (
        <div className="space-y-4 p-5 text-sm">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Phụ trách</dt>
              <dd className="mt-1 flex items-center gap-2"><Avatar id={assignee?.id} name={assignee?.name} /> {assignee?.name ?? UNASSIGNED_LABEL}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ưu tiên</dt>
              <dd className="mt-1"><span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", PRIORITY_PILL[t.priority])}>{PRIORITY_LABELS[t.priority]}</span></dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Hạn chót</dt>
              <dd className="mt-1 flex items-center gap-2">
                {editable ? (
                  <input
                    type="date"
                    value={t.dueDate ?? ""}
                    onChange={(e) => onReschedule(t.id, e.target.value)}
                    aria-label="Đổi hạn chót"
                    className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus:border-ring"
                  />
                ) : (
                  <span>{t.dueDate ? formatDate(t.dueDate) : "—"}</span>
                )}
                {editable && t.dueDate && (
                  <button type="button" title="Bỏ hạn chót" aria-label="Bỏ hạn chót" onClick={() => onReschedule(t.id, "")} className="text-muted-foreground hover:text-destructive"><CalendarX2 className="size-4" /></button>
                )}
              </dd>
              {isOverdue(t) && <p className="mt-1 text-xs font-medium text-destructive">Đã quá hạn</p>}
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Thời gian thực hiện</dt>
              <dd className="mt-1">{formatTimeline(t.startDate, t.endDate) || "—"}</dd>
            </div>
          </dl>
          <div>
            <p className="text-xs text-muted-foreground">Ghi chú</p>
            <p className="mt-1 whitespace-pre-wrap rounded-lg bg-muted/40 p-3 leading-6">{t.description || <span className="text-muted-foreground">Không có ghi chú.</span>}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <span className="text-xs text-muted-foreground">Cập nhật {formatDayMonth(t.updatedAt.slice(0, 10))} · chủ đề {t.topic}</span>
            {editable ? (
              <Link href={`/tasks/board?edit=${t.id}`} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <Pencil className="size-3.5" /> Sửa chi tiết
              </Link>
            ) : (
              <span className="ml-auto text-xs text-muted-foreground">Bạn chưa được duyệt tham gia công việc này</span>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
