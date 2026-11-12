"use client";

import { useMemo } from "react";
import { cn } from "@/core/utils";
import {
  STATUS_BAR,
  STATUS_DOT,
  STATUS_LABELS,
  STATUS_ORDER,
  UNASSIGNED_LABEL,
  dayNumberToKey,
  formatDayMonth,
  formatTimeline,
  keyToDayNumber,
  todayKey,
  type TaskDTO,
} from "../model";
import { useTasks } from "./tasks-provider";

export function TaskTimeline({ tasks, onEdit, onSwitchToList }: { tasks: TaskDTO[]; onEdit: (id: string) => void; onSwitchToList: () => void }) {
  const { person } = useTasks();
  const { rows, undated, min, total, ticks, todayOffset } = useMemo(() => {
    const dated = tasks
      .filter((t) => t.startDate || t.endDate)
      .map((t) => {
        // a task with only one of the two dates is drawn as a single day
        const start = keyToDayNumber((t.startDate || t.endDate)!);
        const end = keyToDayNumber((t.endDate || t.startDate)!);
        return { task: t, start, end: Math.max(start, end) };
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);

    const today = keyToDayNumber(todayKey());
    const rangeStart = dated.length ? Math.min(...dated.map((r) => r.start)) - 1 : today - 2;
    let rangeEnd = dated.length ? Math.max(...dated.map((r) => r.end)) + 1 : today + 11;
    if (rangeEnd - rangeStart + 1 < 14) rangeEnd = rangeStart + 13;
    const days = rangeEnd - rangeStart + 1;
    const step = days <= 21 ? 1 : days <= 70 ? 7 : 14;
    const tickList: { day: number; label: string }[] = [];
    for (let d = rangeStart; d <= rangeEnd; d += step) tickList.push({ day: d, label: formatDayMonth(dayNumberToKey(d)) });

    return {
      rows: dated,
      undated: tasks.filter((t) => !t.startDate && !t.endDate),
      min: rangeStart,
      total: days,
      ticks: tickList,
      todayOffset: today >= rangeStart && today <= rangeEnd ? ((today - rangeStart + 0.5) / days) * 100 : null,
    };
  }, [tasks]);

  const pct = (d: number) => ((d - min) / total) * 100;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {STATUS_ORDER.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full", STATUS_DOT[s])} /> {STATUS_LABELS[s]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-rose-500" /> Hôm nay</span>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[240px_1fr] border-b bg-muted/60">
            <div className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Công việc</div>
            <div className="relative h-10">
              {ticks.map((t) => (
                <span key={t.day} className="absolute top-3 -translate-x-1/2 whitespace-nowrap text-[11px] text-muted-foreground" style={{ left: `${pct(t.day) + 50 / total}%` }}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Chưa có công việc nào được đặt thời gian thực hiện.</p>
          ) : (
            rows.map(({ task, start, end }) => (
              <div key={task.id} className="grid grid-cols-[240px_1fr] border-b last:border-b-0">
                <div className="min-w-0 px-4 py-2.5">
                  <p className="truncate text-sm font-medium" title={task.title}>{task.title}</p>
                  <p className="text-[11px] text-muted-foreground">{person(task.assigneeId)?.name ?? UNASSIGNED_LABEL}</p>
                </div>
                <div className="relative">
                  {ticks.map((t) => <span key={t.day} className="absolute inset-y-0 w-px bg-border" style={{ left: `${pct(t.day)}%` }} />)}
                  {todayOffset !== null && <span className="absolute inset-y-0 z-10 w-0.5 bg-rose-500/80" style={{ left: `${todayOffset}%` }} />}
                  <button
                    type="button"
                    onClick={() => onEdit(task.id)}
                    className={cn("absolute top-1/2 h-7 -translate-y-1/2 overflow-hidden rounded-md px-2 text-left text-[11px] font-medium leading-7 text-white transition", STATUS_BAR[task.status])}
                    style={{ left: `${pct(start)}%`, width: `${Math.max(((end - start + 1) / total) * 100, 1.5)}%` }}
                    title={`${task.title}\n${formatTimeline(task.startDate, task.endDate)} · ${STATUS_LABELS[task.status]}\nBấm để chỉnh sửa`}
                  >
                    <span className="truncate">{formatTimeline(task.startDate, task.endDate)}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {undated.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          <span>{undated.length} công việc chưa có thời gian thực hiện nên không hiển thị trên dòng thời gian.</span>
          <button type="button" onClick={onSwitchToList} className="font-medium text-primary hover:underline">Đặt thời gian ở chế độ Danh sách →</button>
        </div>
      )}
    </div>
  );
}
