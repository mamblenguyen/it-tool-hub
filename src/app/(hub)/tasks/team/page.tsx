"use client";

import { useMemo, useState } from "react";
import Link from "@/components/link";
import { cn } from "@/core/utils";
import { STATUS_LABELS, STATUS_PILL, formatDate, isOverdue } from "@/modules/tasks/model";
import { roleLabel } from "@/core/tools/registry";
import { Avatar } from "@/modules/tasks/components/avatar";
import { useTasks } from "@/modules/tasks/components/tasks-provider";

export default function TeamPage() {
  const { tasks, people, viewer } = useTasks();
  const [selected, setSelected] = useState<string>(viewer.id);

  const rows = useMemo(() => {
    const list = people.map((p) => {
      const own = tasks.filter((t) => t.assigneeId === p.id);
      const open = own.filter((t) => t.status !== "DONE");
      return {
        ...p,
        own,
        total: own.length,
        open: open.length,
        active: own.filter((t) => t.status === "IN_PROGRESS" || t.status === "REVIEW").length,
        done: own.length - open.length,
        overdue: own.filter(isOverdue).length,
      };
    });
    const max = Math.max(1, ...list.map((r) => r.open));
    // the workload bar is relative to the busiest person
    return list.map((r) => ({ ...r, load: Math.round((r.open / max) * 100) }));
  }, [people, tasks]);

  const unassigned = tasks.filter((t) => !t.assigneeId && t.status !== "DONE").length;
  const current = rows.find((r) => r.id === selected) ?? rows[0];

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setSelected(m.id)}
            className={cn("rounded-xl border bg-card p-4 text-left shadow-xs transition", selected === m.id ? "border-primary ring-2 ring-primary/20" : "hover:border-ring/50")}
          >
            <span className="flex items-center gap-3">
              <Avatar id={m.id} name={m.name} size="lg" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{m.name}{m.id === viewer.id && <span className="ml-1 text-xs font-normal text-muted-foreground">(bạn)</span>}</span>
                <span className="block text-xs text-muted-foreground">{roleLabel("tasks", m.role)} · {m.total} việc được giao</span>
              </span>
            </span>
            <span className="mt-4 grid grid-cols-3 gap-2 text-center">
              <span className="rounded-lg bg-muted py-2"><span className="block text-lg font-bold text-amber-600 dark:text-amber-300">{m.active}</span><span className="text-[10px] text-muted-foreground">Đang làm</span></span>
              <span className="rounded-lg bg-muted py-2"><span className="block text-lg font-bold text-emerald-600 dark:text-emerald-300">{m.done}</span><span className="text-[10px] text-muted-foreground">Hoàn thành</span></span>
              <span className="rounded-lg bg-muted py-2"><span className={cn("block text-lg font-bold", m.overdue ? "text-destructive" : "")}>{m.overdue}</span><span className="text-[10px] text-muted-foreground">Quá hạn</span></span>
            </span>
            <span className="mt-4 block">
              <span className="mb-1.5 flex justify-between text-[11px] text-muted-foreground"><span>Khối lượng hiện tại</span><span>{m.open} việc chưa xong</span></span>
              <span className="block h-2 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-500" style={{ width: `${m.load}%` }} />
              </span>
            </span>
          </button>
        ))}
      </section>

      {unassigned > 0 && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">Có {unassigned} công việc chưa xong nhưng chưa giao cho ai.</p>
      )}

      {current && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="mb-4 font-semibold">Công việc của {current.name}</h2>
          {current.own.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa có công việc nào được giao.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {current.own.map((t) => (
                <li key={t.id}>
                  <Link href={`/tasks/board?edit=${t.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{t.title}</span>
                      <span className={cn("text-xs", isOverdue(t) ? "text-destructive" : "text-muted-foreground")}>
                        {t.dueDate ? `Hạn chót ${formatDate(t.dueDate)}${isOverdue(t) ? " · đã quá hạn" : ""}` : "Chưa đặt hạn chót"}
                      </span>
                    </span>
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1", STATUS_PILL[t.status])}>{STATUS_LABELS[t.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="text-xs text-muted-foreground">Danh sách gồm những tài khoản được cấp quyền dùng tool Công việc. Super Admin thêm người ở trang Quản trị Hub.</p>
    </div>
  );
}
