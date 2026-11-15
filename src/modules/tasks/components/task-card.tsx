"use client";

import { CalendarDays } from "lucide-react";
import { cn } from "@/core/utils";
import {
  PRIORITY_LABELS,
  PRIORITY_PILL,
  STATUS_LABELS,
  STATUS_ORDER,
  UNASSIGNED_LABEL,
  canApproveTask,
  canEditTask,
  formatDayMonth,
  formatTimeline,
  hasPendingRequest,
  isOverdue,
  type TaskDTO,
  type TaskStatus,
} from "../model";
import { approveTaskAccess, requestTaskAccess } from "../actions";
import { Avatar } from "./avatar";
import { useTasks } from "./tasks-provider";
import { RelatedApiButton } from "./related-api-button";

const PROGRESS: Record<TaskStatus, number> = { TODO: 0, IN_PROGRESS: 50, REVIEW: 80, DONE: 100 };

export function TaskCard({
  task,
  onStatusChange,
  onOpen,
  dragging,
  dragHandlers,
}: {
  task: TaskDTO;
  onStatusChange: (status: TaskStatus) => void;
  onOpen: () => void;
  dragging: boolean;
  dragHandlers: React.HTMLAttributes<HTMLDivElement> & { draggable: boolean };
}) {
  const { viewer, person, mutate } = useTasks();
  const editable = canEditTask(viewer, task);
  const pending = hasPendingRequest(viewer, task.members);
  const requests = canApproveTask(viewer, task) ? task.members.filter((m) => m.state === "PENDING") : [];
  const assignee = person(task.assigneeId);
  const overdue = isOverdue(task);
  const timeline = formatTimeline(task.startDate, task.endDate);

  return (
    <div
      {...dragHandlers}
      className={cn(
        "rounded-xl border bg-card p-3 shadow-xs transition hover:border-primary/40 hover:shadow-md",
        editable && "cursor-grab active:cursor-grabbing",
        dragging && "scale-[0.98] opacity-50",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-foreground">{task.topic}</span>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", PRIORITY_PILL[task.priority])}>{PRIORITY_LABELS[task.priority]}</span>
      </div>

      <button type="button" onClick={onOpen} className="text-left text-[15px] font-semibold leading-snug hover:text-primary">
        {task.title}
      </button>
      {task.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{task.description}</p>}
      {task.apiEndpoints.length > 0 && <div className="mt-2"><RelatedApiButton apis={task.apiEndpoints} /></div>}

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
          <span>Tiến độ</span>
          <span className="font-medium text-foreground">{PROGRESS[task.status]}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-violet-500" style={{ width: `${PROGRESS[task.status]}%` }} />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className="flex min-w-0 items-center gap-2">
          <Avatar id={assignee?.id} name={assignee?.name} />
          <span className="truncate">{assignee?.name ?? UNASSIGNED_LABEL}</span>
        </span>
        {task.dueDate && (
          <span className={cn("flex shrink-0 items-center gap-1", overdue ? "font-medium text-destructive" : "text-muted-foreground")} title={overdue ? "Đã quá hạn" : "Hạn chót"}>
            <CalendarDays className="size-3.5" /> {formatDayMonth(task.dueDate)}
          </span>
        )}
      </div>
      {timeline && <p className="mt-1.5 text-[11px] text-muted-foreground">Thời gian: {timeline}</p>}

      <select
        value={task.status}
        disabled={!editable}
        onChange={(e) => onStatusChange(e.target.value as TaskStatus)}
        title={editable ? "Đổi trạng thái" : "Bạn cần được duyệt tham gia để sửa công việc này"}
        aria-label="Trạng thái"
        className="mt-3 h-8 w-full rounded-md border bg-background px-2 text-xs outline-none focus:border-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {STATUS_ORDER.map((s) => (
          <option key={s} value={s}>{STATUS_LABELS[s]}</option>
        ))}
      </select>

      {!editable &&
        (pending ? (
          <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1.5 text-center text-[11px] font-medium text-amber-800 dark:text-amber-200">Đang chờ duyệt tham gia</p>
        ) : (
          <button
            type="button"
            onClick={() => mutate(() => requestTaskAccess(task.id), "Đã gửi yêu cầu tham gia")}
            className="mt-2 w-full rounded-md bg-primary/10 px-2 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/15"
          >
            Xin tham gia để chỉnh sửa
          </button>
        ))}

      {requests.length > 0 && (
        <div className="mt-2 space-y-1 rounded-md border border-violet-500/30 bg-violet-500/5 p-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">Xin tham gia</p>
          {requests.map((r) => (
            <button
              key={r.userId}
              type="button"
              onClick={() => mutate(() => approveTaskAccess(task.id, r.userId), "Đã duyệt")}
              className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-xs hover:bg-violet-500/10"
            >
              <span className="truncate">{person(r.userId)?.name ?? "Người dùng"}</span>
              <span className="font-semibold text-violet-700 dark:text-violet-300">Duyệt</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
