"use client";

import { usePathname, useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TOOL_NAV, isActive } from "@/components/shell/nav";
import { useTasks } from "./tasks-provider";

export const TASKS_NAV = TOOL_NAV.tasks;

/** Thanh công cụ của tool Công việc: tiêu đề trang, tìm kiếm, tạo việc. Menu các trang nằm ở sidebar trái. */
export function TasksNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { search, setSearch } = useTasks();
  const current = [...TASKS_NAV].sort((a, b) => b.href.length - a.href.length).find((l) => isActive(pathname, l));
  const Icon = current?.icon;
  return (
    <div className="border-b bg-card/40">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 md:px-8">
        <h1 className="flex items-center gap-2.5 text-lg font-semibold">
          {Icon && (
            <span className="grid size-8 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
              <Icon className="size-4" />
            </span>
          )}
          {current?.label ?? "Công việc"}
        </h1>
        <form
          className="ml-auto flex items-center gap-2 rounded-md border bg-background px-2.5 focus-within:ring-[3px] focus-within:ring-ring/40"
          onSubmit={(e) => {
            e.preventDefault();
            if (pathname !== "/tasks/board") router.push("/tasks/board");
          }}
        >
          <Search className="size-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm công việc, người phụ trách..."
            aria-label="Tìm công việc"
            className="h-9 w-44 bg-transparent text-sm outline-none placeholder:text-muted-foreground sm:w-60"
          />
        </form>
        <Button onClick={() => router.push(`/tasks/board?view=list&new=${Date.now()}`)}>
          <Plus className="size-4" /> Tạo công việc
        </Button>
      </div>
    </div>
  );
}
