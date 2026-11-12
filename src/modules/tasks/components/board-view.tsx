"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ChartGantt, SquareKanban, Table2, X } from "lucide-react";
import { cn } from "@/core/utils";
import { DEFAULT_TOPIC, STATUS_LABELS, STATUS_ORDER, UNASSIGNED_LABEL, canEditTask, type TaskStatus } from "../model";
import { moveTask } from "../actions";
import { TaskCard } from "./task-card";
import { TaskTable, type TableRequest } from "./task-table";
import { TaskTimeline } from "./task-timeline";
import { useTasks } from "./tasks-provider";

export type BoardMode = "kanban" | "list" | "timeline";

const VIEWS: { key: BoardMode; label: string; icon: typeof Table2 }[] = [
  { key: "kanban", label: "Bảng Kanban", icon: SquareKanban },
  { key: "list", label: "Danh sách", icon: Table2 },
  { key: "timeline", label: "Dòng thời gian", icon: ChartGantt },
];
const VIEW_KEY = "hub-tasks-view";

const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readStoredView = (): BoardMode | null => {
  try {
    const saved = window.localStorage.getItem(VIEW_KEY) as BoardMode | null;
    return saved && VIEWS.some((v) => v.key === saved) ? saved : null;
  } catch {
    return null; // storage unavailable
  }
};
const selectCls = "h-9 rounded-md border bg-background px-3 text-sm outline-none focus:border-ring";

export function BoardView({ initialView, newNonce, editId, initialProject }: { initialView?: BoardMode; newNonce?: string; editId?: string; initialProject?: string }) {
  const router = useRouter();
  const { tasks, people, projects, person, search, setSearch, viewer, mutate, patchTasks } = useTasks();
  const { notify } = useTasks();
  // last view remembered per browser; read through useSyncExternalStore so server and client renders agree
  const storedView = useSyncExternalStore(subscribeStorage, readStoredView, () => null);
  const [chosen, setChosen] = useState<BoardMode | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [memberFilter, setMemberFilter] = useState("all");
  const [topicFilter, setTopicFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState(initialProject ?? "all");
  const [dragged, setDragged] = useState<string | null>(null);
  const [localEdit, setLocalEdit] = useState<{ id: string; seq: number } | null>(null);
  const editSeq = useRef(0);
  const [dismissedUrlRequest, setDismissedUrlRequest] = useState<string | null>(null);

  // Requests coming from the URL: "Tạo công việc" (?new=<nonce>, new on every click) or a link to a task (?edit=<id>).
  const urlRequest: TableRequest | null = newNonce ? { kind: "new", key: `n:${newNonce}` } : editId ? { kind: "edit", id: editId, key: `e:${editId}` } : null;
  const urlActive = !!urlRequest && urlRequest.key !== dismissedUrlRequest;
  const view: BoardMode = urlActive ? "list" : chosen ?? initialView ?? storedView ?? "kanban";
  const tableRequest: TableRequest | null = localEdit ? { kind: "edit", id: localEdit.id, key: `l:${localEdit.seq}` } : urlActive ? urlRequest : null;

  // drop ?new= from the address once handled, so a reload does not open another empty row
  useEffect(() => {
    if (newNonce) router.replace("/tasks/board?view=list", { scroll: false });
  }, [newNonce, router]);

  const changeView = (next: BoardMode) => {
    setChosen(next);
    if (urlRequest) setDismissedUrlRequest(urlRequest.key);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* storage unavailable */
    }
  };

  const openEditor = (id: string) => {
    const task = tasks.find((t) => t.id === id);
    if (task && !canEditTask(viewer, task)) {
      notify("Bạn cần được duyệt tham gia trước khi sửa công việc này (bấm “Xin tham gia để chỉnh sửa” trên thẻ).", "error");
      return;
    }
    setLocalEdit({ id, seq: ++editSeq.current });
    changeView("list");
  };

  const topics = useMemo(() => Array.from(new Set(tasks.map((t) => t.topic))).sort((a, b) => a.localeCompare(b, "vi")), [tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const who = person(t.assigneeId)?.name ?? UNASSIGNED_LABEL;
      const hay = `${t.topic} ${t.title} ${who} ${t.description}`.toLowerCase();
      return (
        (!q || hay.includes(q)) &&
        (statusFilter === "all" || t.status === statusFilter) &&
        (memberFilter === "all" || (memberFilter === "none" ? !t.assigneeId : t.assigneeId === memberFilter)) &&
        (topicFilter === "all" || t.topic === topicFilter) &&
        (projectFilter === "all" || t.projectId === projectFilter)
      );
    });
  }, [tasks, search, statusFilter, memberFilter, topicFilter, projectFilter, person]);

  const hasFilter = !!search || statusFilter !== "all" || memberFilter !== "all" || topicFilter !== "all" || projectFilter !== "all";

  /** Moves a task to a column (optionally before another card) and saves the column order. */
  const move = (id: string, status: TaskStatus, beforeId?: string) => {
    const column = tasks.filter((t) => t.status === status && t.id !== id).sort((a, b) => a.position - b.position).map((t) => t.id);
    const at = beforeId ? column.indexOf(beforeId) : -1;
    column.splice(at >= 0 ? at : column.length, 0, id);
    const order = new Map(column.map((x, i) => [x, i]));
    // optimistic: show the result immediately, the server answer replaces it
    patchTasks((all) => all.map((t) => (t.id === id ? { ...t, status, position: order.get(id)! } : order.has(t.id) ? { ...t, position: order.get(t.id)! } : t)));
    const from = tasks.find((t) => t.id === id)?.status;
    void mutate(() => moveTask(id, status, column), from !== status ? `Đã chuyển sang ${STATUS_LABELS[status]}` : undefined);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {VIEWS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => changeView(key)}
              className={cn("inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition", view === key ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={selectCls} aria-label="Lọc dự án">
            <option value="all">Tất cả dự án</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | TaskStatus)} className={selectCls} aria-label="Lọc trạng thái">
            <option value="all">Tất cả trạng thái</option>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className={selectCls} aria-label="Lọc người phụ trách">
            <option value="all">Tất cả thành viên</option>
            <option value={viewer.id}>Việc của tôi</option>
            {people.filter((p) => p.id !== viewer.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="none">{UNASSIGNED_LABEL}</option>
          </select>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setMemberFilter("all");
                setTopicFilter("all");
                setProjectFilter("all");
              }}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" /> Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-muted-foreground">Chủ đề:</span>
        {["all", ...topics].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTopicFilter(t)}
            className={cn("rounded-full px-3 py-1 text-xs font-medium transition", topicFilter === t ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}
          >
            {t === "all" ? "Tất cả" : t}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">{filtered.length}/{tasks.length} công việc</span>
      </div>

      {view === "list" ? (
        <TaskTable
          tasks={filtered}
          defaultTopic={topicFilter !== "all" ? topicFilter : DEFAULT_TOPIC}
          defaultProject={projectFilter !== "all" ? projectFilter : undefined}
          request={tableRequest}
        />
      ) : view === "timeline" ? (
        <TaskTimeline tasks={filtered} onEdit={openEditor} onSwitchToList={() => changeView("list")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_ORDER.map((status) => {
            const column = filtered.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
            return (
              <div
                key={status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged) move(dragged, status);
                  setDragged(null);
                }}
                className={cn("min-h-[320px] rounded-xl border p-3 transition", dragged ? "border-primary/40 bg-primary/[0.03]" : "bg-muted/30")}
              >
                <div className="mb-3 flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold">{STATUS_LABELS[status]}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{column.length}</span>
                </div>
                <div className="space-y-3">
                  {column.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">Kéo công việc vào đây</div>
                  ) : (
                    column.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        dragging={dragged === t.id}
                        onOpen={() => openEditor(t.id)}
                        onStatusChange={(s) => move(t.id, s)}
                        dragHandlers={{
                          draggable: true,
                          onDragStart: (e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", t.id);
                            setDragged(t.id);
                          },
                          onDragEnd: () => setDragged(null),
                          onDragOver: (e) => e.preventDefault(),
                          onDrop: (e) => {
                            // dropped on a card: insert before it (in that card's column)
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragged && dragged !== t.id) move(dragged, t.status, t.id);
                            setDragged(null);
                          },
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
