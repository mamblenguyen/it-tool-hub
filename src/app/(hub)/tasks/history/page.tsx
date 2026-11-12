"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { ActivityFilter } from "@/modules/tasks/model";
import { useTasks } from "@/modules/tasks/components/tasks-provider";
import { ActivityFeed } from "@/modules/tasks/components/activity-feed";

const selectCls = "h-9 rounded-md border bg-background px-3 text-sm outline-none focus:border-ring";

export default function HistoryPage() {
  const { projects, people } = useTasks();
  const [projectId, setProjectId] = useState("");
  const [actorId, setActorId] = useState("");
  const [scope, setScope] = useState<"" | "task" | "project">("");

  const filter: ActivityFilter = {
    ...(projectId ? { projectId } : {}),
    ...(actorId ? { actorId } : {}),
    ...(scope ? { scope } : {}),
  };
  const filtered = !!(projectId || actorId || scope);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={selectCls} aria-label="Lọc theo dự án">
          <option value="">Tất cả dự án</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={actorId} onChange={(e) => setActorId(e.target.value)} className={selectCls} aria-label="Lọc theo người thực hiện">
          <option value="">Mọi người</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className={selectCls} aria-label="Lọc theo loại">
          <option value="">Công việc & dự án</option>
          <option value="task">Chỉ công việc</option>
          <option value="project">Chỉ dự án</option>
        </select>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setProjectId("");
              setActorId("");
              setScope("");
            }}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" /> Xóa bộ lọc
          </button>
        )}
        <p className="ml-auto text-xs text-muted-foreground">Mọi thay đổi trong tool Công việc, mới nhất ở trên</p>
      </div>
      <div className="rounded-xl border bg-card shadow-xs [&_.sticky]:bg-card/95">
        <ActivityFeed filter={filter} showProject={!projectId} />
      </div>
    </section>
  );
}
