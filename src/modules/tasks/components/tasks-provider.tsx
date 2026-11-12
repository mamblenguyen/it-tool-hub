"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, TriangleAlert, X } from "lucide-react";
import type { ActionResult } from "@/core/errors";
import type { PersonDTO, Snapshot, TaskDTO, Viewer } from "../model";
import { refreshSnapshot } from "../actions";

type Toast = { id: number; tone: "success" | "error"; text: string };

type TasksContextValue = Snapshot & {
  viewer: Viewer;
  search: string;
  setSearch: (v: string) => void;
  person: (id: string | null | undefined) => PersonDTO | undefined;
  /** Runs a server action that returns a snapshot; applies it, or shows the error. Resolves to success. */
  mutate: (action: () => Promise<ActionResult<Snapshot>>, success?: string) => Promise<boolean>;
  /** Optimistic local change (e.g. drag & drop) before the server answers */
  patchTasks: (fn: (tasks: TaskDTO[]) => TaskDTO[]) => void;
  notify: (text: string, tone?: Toast["tone"]) => void;
};

const TasksContext = createContext<TasksContextValue | null>(null);

export function TasksProvider({ initial, viewer, children }: { initial: Snapshot; viewer: Viewer; children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [search, setSearch] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const notify = useCallback((text: string, tone: Toast["tone"] = "success") => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-3), { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3000);
  }, []);

  const mutate = useCallback(
    async (action: () => Promise<ActionResult<Snapshot>>, success?: string) => {
      const before = snapshot;
      let res: ActionResult<Snapshot>;
      try {
        res = await action();
      } catch {
        setSnapshot(before);
        notify("Không gửi được yêu cầu tới máy chủ. Kiểm tra mạng rồi thử lại.", "error");
        return false;
      }
      if (!res.ok) {
        setSnapshot(before);
        const fieldMsg = res.error.fields ? Object.values(res.error.fields)[0] : undefined;
        notify(fieldMsg ? `${res.error.message}: ${fieldMsg}` : res.error.message, "error");
        return false;
      }
      setSnapshot(res.data);
      if (success) notify(success);
      return true;
    },
    [snapshot, notify],
  );

  // Pick up colleagues' changes when the tab becomes visible again (at most every 20s).
  const lastRefresh = useRef(0);
  useEffect(() => {
    lastRefresh.current = Date.now(); // the server just rendered fresh data
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || Date.now() - lastRefresh.current < 20_000) return;
      lastRefresh.current = Date.now();
      try {
        const res = await refreshSnapshot();
        if (res.ok) setSnapshot(res.data);
      } catch {
        /* offline: keep the current data */
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const patchTasks = useCallback((fn: (tasks: TaskDTO[]) => TaskDTO[]) => setSnapshot((s) => ({ ...s, tasks: fn(s.tasks) })), []);

  const value = useMemo<TasksContextValue>(() => {
    const byId = new Map(snapshot.people.map((p) => [p.id, p]));
    return {
      ...snapshot,
      viewer,
      search,
      setSearch,
      person: (id) => (id ? byId.get(id) : undefined),
      mutate,
      patchTasks,
      notify,
    };
  }, [snapshot, viewer, search, mutate, patchTasks, notify]);

  return (
    <TasksContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-2 rounded-lg border bg-popover p-3 text-sm shadow-lg ${t.tone === "error" ? "border-destructive/40" : ""}`}
          >
            {t.tone === "error" ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />}
            <span className="flex-1">{t.text}</span>
            <button type="button" aria-label="Đóng" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </TasksContext.Provider>
  );
}

export function useTasks() {
  const ctx = useContext(TasksContext);
  if (!ctx) throw new Error("useTasks must be used inside TasksProvider");
  return ctx;
}
