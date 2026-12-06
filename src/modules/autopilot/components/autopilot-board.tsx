"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Bot, FolderGit2, KeyRound, Loader2, Pause, Play, Plus } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { ProjectDTO, Snapshot } from "../model";
import { addProject, refreshSnapshot, setPause } from "../actions";
import type { Act } from "./task-card";
import { AccountsPanel } from "./accounts-panel";
import { ProjectWorkspace } from "./project-workspace";
import { GithubSelect, inputCls } from "./project-settings";

type View = { kind: "project"; id: string } | { kind: "accounts" };

export function AutopilotBoard({ initial }: { initial: Snapshot }) {
  const [snap, setSnap] = useState(initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [view, setView] = useState<View>(() => {
    // mở sẵn dự án đang có việc cần chú ý nhất
    const score = (p: ProjectDTO) => initial.tasks.filter((t) => t.projectId === p.id && (t.status === "running" || t.status === "review")).length;
    const best = [...initial.projects].sort((a, b) => score(b) - score(a))[0];
    return best ? { kind: "project", id: best.id } : { kind: "accounts" };
  });
  const [adding, setAdding] = useState(false);

  /** Chạy một action, cập nhật ảnh chụp hoặc hiện lỗi. */
  const act: Act = useCallback((fn, after) => {
    setError("");
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        setSnap(r.data);
        after?.(r.data);
      } else setError(r.error.message);
    });
  }, []);

  // Cập nhật gần thời gian thực khi tab đang mở: 4 giây nếu có việc đang chạy / chờ chạy / đang quét, rảnh thì 20 giây.
  // Mỗi lần là một loạt truy vấn database, mà tab này thường để mở cả ngày.
  const snapRef = useRef(snap);
  useEffect(() => {
    snapRef.current = snap;
  }, [snap]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      if (!document.hidden) {
        const r = await refreshSnapshot();
        if (r.ok && !stopped) setSnap(r.data);
      }
      if (stopped) return;
      const s = snapRef.current;
      const busy = s.tasks.some((t) => t.status === "running" || t.status === "approved") || s.projects.some((p) => p.scanPending || p.state === "PENDING");
      timer = setTimeout(loop, busy ? 4000 : 20_000);
    };
    timer = setTimeout(loop, 4000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Dự án đang xem bị xóa → về dự án đầu tiên
  const current = view.kind === "project" ? snap.projects.find((p) => p.id === view.id) : undefined;
  const effective: View = view.kind === "accounts" ? view : current ? view : snap.projects[0] ? { kind: "project", id: snap.projects[0].id } : { kind: "accounts" };
  const project = effective.kind === "project" ? snap.projects.find((p) => p.id === effective.id) : undefined;

  const counts = useMemo(() => {
    const m: Record<string, { running: number; review: number; todo: number }> = {};
    for (const p of snap.projects) m[p.id] = { running: 0, review: 0, todo: 0 };
    for (const t of snap.tasks) {
      const c = m[t.projectId];
      if (!c) continue;
      if (t.status === "running") c.running++;
      else if (t.status === "review") c.review++;
      else if (t.status === "proposed" || t.status === "todo") c.todo++;
    }
    return m;
  }, [snap.projects, snap.tasks]);

  const accountAlerts = snap.accounts.filter((a) => a.enabled && (a.status === "invalid" || a.status === "limited")).length;

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-8.5rem)] lg:min-h-[34rem]">
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-300"><Bot className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight">Autopilot</h1>
          <p className="truncate text-xs text-muted-foreground">Tick việc, bấm xác nhận. Claude trên máy worker tự làm, kiểm tra và mở PR.</p>
        </div>
        <WorkerBadge worker={snap.worker} />
        {snap.worker.pausedUntil ? (
          <Button variant="outline" size="sm" onClick={() => act(() => setPause(0))}><Play className="size-3.5" /> Chạy lại</Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => act(() => setPause(60))}><Pause className="size-3.5" /> Tạm dừng 1 giờ</Button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="flex min-h-0 gap-2 overflow-x-auto lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden" aria-label="Dự án">
          <p className="hidden px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground lg:block">Dự án</p>
          {snap.projects.map((p) => {
            const c = counts[p.id];
            const active = effective.kind === "project" && effective.id === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setView({ kind: "project", id: p.id })}
                aria-current={active}
                className={cn(
                  "shrink-0 rounded-lg border px-3 py-2 text-left transition-colors lg:w-full",
                  active ? "border-primary/50 bg-primary/5" : "bg-card hover:bg-muted/60",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <FolderGit2 className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{p.name}</span>
                  {p.state !== "READY" && <span className={cn("size-2 shrink-0 rounded-full", p.state === "ERROR" ? "bg-destructive" : "bg-amber-500")} title={p.state === "ERROR" ? "Lỗi" : "Đang chờ worker kiểm tra"} />}
                </span>
                <span className="mt-1 flex flex-wrap gap-1 text-[11px]">
                  {c.running > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-300"><Loader2 className="size-2.5 animate-spin" />{c.running} đang làm</span>}
                  {c.review > 0 && <span className="rounded-full bg-emerald-500/15 px-1.5 text-emerald-700 dark:text-emerald-300">{c.review} chờ xem</span>}
                  {c.todo > 0 && <span className="rounded-full bg-muted px-1.5 text-muted-foreground">{c.todo} cần duyệt</span>}
                  {c.running + c.review + c.todo === 0 && <span className="text-muted-foreground">Không có việc</span>}
                </span>
              </button>
            );
          })}

          {adding ? (
            <NewProject accounts={snap.accounts} act={act} done={() => setAdding(false)} />
          ) : (
            <Button variant="outline" size="sm" className="shrink-0 lg:w-full" onClick={() => setAdding(true)}><Plus className="size-3.5" /> Thêm dự án</Button>
          )}

          <div className="hidden flex-1 lg:block" />
          <button
            onClick={() => setView({ kind: "accounts" })}
            aria-current={effective.kind === "accounts"}
            className={cn("flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors lg:w-full", effective.kind === "accounts" ? "border-primary/50 bg-primary/5" : "bg-card hover:bg-muted/60")}
          >
            <KeyRound className="size-4 text-muted-foreground" /> Tài khoản
            <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
              {snap.accounts.length}
              {accountAlerts > 0 && <span className="rounded-full bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-300">{accountAlerts} cần chú ý</span>}
            </span>
          </button>
        </aside>

        <main className="min-h-0 min-w-0">
          {project ? (
            <ProjectWorkspace key={project.id} project={project} tasks={snap.tasks.filter((t) => t.projectId === project.id)} reports={snap.reports} accounts={snap.accounts} act={act} pending={pending} onDeleted={() => setView({ kind: "accounts" })} />
          ) : effective.kind === "accounts" ? (
            <div className="h-full overflow-y-auto"><AccountsPanel accounts={snap.accounts} act={act} /></div>
          ) : (
            <div className="grid h-full place-items-center rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có dự án. Bấm “Thêm dự án” ở bên trái.</div>
          )}
        </main>
      </div>
    </div>
  );
}

function WorkerBadge({ worker }: { worker: Snapshot["worker"] }) {
  const paused = !!worker.pausedUntil;
  return (
    <span
      title={worker.seenAt ? `Lần cuối thấy worker: ${new Date(worker.seenAt).toLocaleString("vi-VN")}` : "Worker chưa từng kết nối"}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", worker.online ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-destructive/15 text-destructive")}
    >
      <span className={cn("size-2 rounded-full", worker.online ? "bg-emerald-500" : "bg-destructive")} />
      {worker.online ? (paused ? "Worker online · đang tạm dừng" : "Worker online") : "Worker offline · việc chạy khi worker bật lại"}
    </span>
  );
}

function NewProject({ accounts, act, done }: { accounts: Snapshot["accounts"]; act: Act; done: () => void }) {
  const [source, setSource] = useState("");
  const [name, setName] = useState("");
  const [github, setGithub] = useState("");
  return (
    <form
      className="w-64 shrink-0 space-y-2 rounded-lg border bg-card p-3 lg:w-full"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => addProject({ source, name, githubAccountId: github || null }), done);
      }}
    >
      <input className={cn(inputCls, "w-full")} placeholder="Đường dẫn repo trên worker hoặc URL git" value={source} onChange={(e) => setSource(e.target.value)} required maxLength={500} autoFocus />
      <input className={cn(inputCls, "w-full")} placeholder="Tên (tuỳ chọn)" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      <GithubSelect accounts={accounts} value={github} onChange={setGithub} className="w-full" />
      <div className="flex gap-2"><Button type="submit" size="sm">Thêm</Button><Button type="button" variant="ghost" size="sm" onClick={done}>Hủy</Button></div>
    </form>
  );
}
