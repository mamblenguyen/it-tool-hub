"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Bot, CheckCheck, ExternalLink, Loader2, Pause, Play, Plus, RefreshCw, Settings2, Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/core/errors";
import {
  PRIORITY_LABELS,
  REJECTABLE,
  SELECTABLE,
  STATUS_LABELS,
  STATUS_ORDER,
  type AutopilotPriority,
  type AutopilotStatus,
  type ProjectDTO,
  type Snapshot,
  type TaskDTO,
} from "../model";
import { addProject, addTask, approveTasks, deleteProject, deleteTask, editTask, getTaskDetail, markDone, refreshSnapshot, rejectTask, requestScan, setPause, updateProject } from "../actions";

const STATUS_TONE: Record<AutopilotStatus, string> = {
  proposed: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  todo: "bg-muted text-muted-foreground",
  approved: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  running: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  review: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  done: "bg-muted text-muted-foreground",
  failed: "bg-destructive/15 text-destructive",
  rejected: "bg-muted text-muted-foreground line-through",
};
const PRIORITY_TONE: Record<AutopilotPriority, string> = { high: "text-destructive", medium: "text-amber-600 dark:text-amber-300", low: "text-muted-foreground" };

const inputCls = "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";
const card = "rounded-xl border bg-card p-4 shadow-xs";

export function AutopilotBoard({ initial }: { initial: Snapshot }) {
  const [snap, setSnap] = useState(initial);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState("");

  /** Chạy một action, cập nhật ảnh chụp hoặc hiện lỗi. */
  const act = useCallback(<T extends Snapshot>(fn: () => Promise<ActionResult<T>>, after?: (d: T) => void) => {
    setError("");
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        setSnap(r.data);
        after?.(r.data);
      } else setError(r.error.message);
    });
  }, []);

  // Cập nhật gần thời gian thực: hỏi lại mỗi 4 giây khi tab đang mở
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      const r = await refreshSnapshot();
      if (r.ok) setSnap(r.data);
    }, 4000);
    return () => clearInterval(t);
  }, []);

  // Việc không còn chọn được nữa (vd. worker vừa nhận) tự rơi khỏi danh sách đã tick
  const chosen = useMemo(() => new Set([...selected].filter((id) => snap.tasks.some((t) => t.id === id && SELECTABLE.includes(t.status)))), [selected, snap.tasks]);

  const projectName = useMemo(() => Object.fromEntries(snap.projects.map((p) => [p.id, p.name])), [snap.projects]);
  const ready = snap.projects.filter((p) => p.state === "READY");
  const tasks = useMemo(() => [...snap.tasks].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)), [snap.tasks]);
  const latestReport = useMemo(() => {
    const m = new Map<string, Snapshot["reports"][number]>();
    for (const r of snap.reports) if (!m.has(r.projectId)) m.set(r.projectId, r);
    return [...m.values()];
  }, [snap.reports]);

  const toggle = (id: string, on: boolean) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <div className="space-y-5 pb-28">
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-300"><Bot className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold">Autopilot</h1>
          <p className="text-sm text-muted-foreground">Tick việc, bấm xác nhận. Claude trên máy worker tự làm, kiểm tra và mở PR.</p>
        </div>
        <WorkerBadge worker={snap.worker} />
        {snap.worker.pausedUntil ? (
          <Button variant="outline" size="sm" onClick={() => act(() => setPause(0))}><Play className="size-3.5" /> Chạy lại</Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => act(() => setPause(60))}><Pause className="size-3.5" /> Tạm dừng 1 giờ</Button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {notice && <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}

      <Projects projects={snap.projects} act={act} />

      {latestReport.length > 0 && (
        <section className={card}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Báo cáo mới nhất</h2>
          <div className="space-y-4">
            {latestReport.map((r) => (
              <div key={r.id}>
                <p className="text-sm font-semibold">{projectName[r.projectId] ?? "?"} <span className="font-normal text-muted-foreground">· {new Date(r.createdAt).toLocaleString("vi-VN")} · +{r.added} việc đề xuất</span></p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{r.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Việc cần làm</h2>
        <AddTask projects={ready} act={act} />
        <ul className="mt-3 space-y-2">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} project={projectName[t.projectId] ?? "?"} checked={chosen.has(t.id)} onCheck={(on) => toggle(t.id, on)} act={act} />
          ))}
          {tasks.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Chưa có việc nào. Thêm việc hoặc bấm &ldquo;Quét ngay&rdquo; ở một dự án.</li>}
        </ul>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/90 px-4 py-3 backdrop-blur md:left-[var(--sidebar-width,0px)]">
        <div className="mx-auto flex max-w-5xl items-center justify-center gap-3">
          <span className="text-sm text-muted-foreground">{chosen.size ? `Đã chọn ${chosen.size} việc` : "Tick vào các việc rồi bấm xác nhận"}</span>
          <Button
            disabled={!chosen.size || pending}
            onClick={() =>
              act(
                () => approveTasks([...chosen]),
                (d) => {
                  setSelected(new Set());
                  setNotice(`Đã xác nhận ${d.approved} việc. Worker sẽ tự thực hiện, bạn có thể đóng trang.`);
                  setTimeout(() => setNotice(""), 8000);
                },
              )
            }
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />} Xác nhận thực hiện
          </Button>
        </div>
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
      {worker.online ? (paused ? "Worker online · đang tạm dừng" : "Worker online") : "Worker offline · việc sẽ chạy khi worker bật lại"}
    </span>
  );
}

type Act = <T extends Snapshot>(fn: () => Promise<ActionResult<T>>, after?: (d: T) => void) => void;

function Projects({ projects, act }: { projects: ProjectDTO[]; act: Act }) {
  const [source, setSource] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className={card}>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Dự án</h2>
      <ul className="space-y-2">
        {projects.map((p) => (
          <li key={p.id} className="rounded-lg border bg-background/50 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm font-semibold">
                {p.name}{" "}
                <span className={cn("ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold", p.state === "READY" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : p.state === "ERROR" ? "bg-destructive/15 text-destructive" : "bg-amber-500/15 text-amber-700 dark:text-amber-300")}>
                  {p.state === "READY" ? p.baseBranch : p.state === "ERROR" ? "Lỗi" : "Đang chờ worker kiểm tra…"}
                </span>
                {p.scanPending && <span className="ml-1 text-xs font-normal text-muted-foreground">đang chờ quét…</span>}
              </p>
              <Button variant="outline" size="sm" disabled={p.state !== "READY" || p.scanPending} onClick={() => act(() => requestScan(p.id))}><RefreshCw className="size-3.5" /> Quét ngay</Button>
              <Button variant="outline" size="sm" disabled={p.state !== "READY"} onClick={() => setEditing(editing === p.id ? null : p.id)}><Settings2 className="size-3.5" /> Cấu hình</Button>
              <Button variant="ghost" size="icon" aria-label="Xóa dự án" onClick={() => confirm(`Xóa "${p.name}" khỏi Autopilot? (không xóa code)`) && act(() => deleteProject(p.id))}><Trash2 className="size-4" /></Button>
            </div>
            <p className="mt-1 break-all text-xs text-muted-foreground">
              {p.path || p.source}
              {p.state === "READY" && <> · kiểm tra: {p.checks.length ? p.checks.join(" → ") : "(không có)"} · {p.push ? `tự push${p.pr ? " + PR" : ""}` : "chỉ commit local"}</>}
            </p>
            {p.error && <p className="mt-1 text-xs text-destructive">{p.error}</p>}
            {editing === p.id && <ProjectEditor project={p} act={act} done={() => setEditing(null)} />}
          </li>
        ))}
        {projects.length === 0 && <li className="text-sm text-muted-foreground">Chưa có dự án. Nhập đường dẫn git repo trên máy worker (vd. /home/autopilot/it-tool-hub) hoặc URL git.</li>}
      </ul>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addProject({ source, name }), () => { setSource(""); setName(""); });
        }}
      >
        <input className={cn(inputCls, "min-w-56 flex-1")} placeholder="Đường dẫn repo trên worker hoặc URL git" value={source} onChange={(e) => setSource(e.target.value)} required maxLength={500} />
        <input className={cn(inputCls, "w-44")} placeholder="Tên (tuỳ chọn)" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <Button type="submit"><Plus className="size-4" /> Thêm dự án</Button>
      </form>
    </section>
  );
}

function ProjectEditor({ project, act, done }: { project: ProjectDTO; act: Act; done: () => void }) {
  const [name, setName] = useState(project.name);
  const [checks, setChecks] = useState(project.checks.join("\n"));
  const [setup, setSetup] = useState(project.setup);
  const [push, setPush] = useState(project.push);
  const [pr, setPr] = useState(project.pr);
  const [autoScan, setAutoScan] = useState(project.autoScan);

  return (
    <form
      className="mt-3 space-y-3 rounded-lg border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => updateProject({ id: project.id, name, checks: checks.split("\n").map((c) => c.trim()).filter(Boolean), setup, push, pr, autoScan }), done);
      }}
    >
      <label className="block text-xs font-medium">Tên<input className={cn(inputCls, "mt-1 w-full")} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
      <label className="block text-xs font-medium">
        Lệnh kiểm tra (mỗi dòng một lệnh; Claude phải qua hết mới commit)
        <textarea className={cn(inputCls, "mt-1 h-24 w-full py-2 font-mono text-xs")} value={checks} onChange={(e) => setChecks(e.target.value)} placeholder={"npm run typecheck\nnpm test"} />
      </label>
      <label className="block text-xs font-medium">Lệnh cài đặt trước khi làm (tuỳ chọn, vd. npm ci)<input className={cn(inputCls, "mt-1 w-full font-mono text-xs")} value={setup} onChange={(e) => setSetup(e.target.value)} maxLength={300} /></label>
      <p className="text-xs text-muted-foreground">Các lệnh này chạy trên máy worker. Chỉ người có vai trò điều khiển Autopilot mới sửa được.</p>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} /> Tự push nhánh</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={pr} disabled={!push} onChange={(e) => setPr(e.target.checked)} /> Tự mở PR</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={autoScan} onChange={(e) => setAutoScan(e.target.checked)} /> Tự quét mỗi ngày</label>
      </div>
      <div className="flex gap-2"><Button type="submit" size="sm">Lưu</Button><Button type="button" variant="ghost" size="sm" onClick={done}>Đóng</Button></div>
    </form>
  );
}

function AddTask({ projects, act }: { projects: ProjectDTO[]; act: Act }) {
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<AutopilotPriority>("medium");
  const pid = projects.some((p) => p.id === projectId) ? projectId : (projects[0]?.id ?? "");

  if (!projects.length) return <p className="text-sm text-muted-foreground">Cần ít nhất một dự án đã sẵn sàng để thêm việc.</p>;
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => addTask({ projectId: pid, title, description, priority }), () => { setTitle(""); setDescription(""); });
      }}
    >
      <div className="flex flex-wrap gap-2">
        <select className={inputCls} value={pid} onChange={(e) => setProjectId(e.target.value)} aria-label="Dự án">{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <input className={cn(inputCls, "min-w-56 flex-1")} placeholder="Việc cần làm (vd. Thêm validate email ở form đăng ký)" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as AutopilotPriority)} aria-label="Ưu tiên">
          {(Object.keys(PRIORITY_LABELS) as AutopilotPriority[]).map((k) => <option key={k} value={k}>Ưu tiên {PRIORITY_LABELS[k].toLowerCase()}</option>)}
        </select>
        <Button type="submit"><Plus className="size-4" /> Thêm</Button>
      </div>
      <textarea className={cn(inputCls, "h-16 w-full py-2")} placeholder="Mô tả chi tiết (tuỳ chọn): file liên quan, tiêu chí hoàn thành…" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={8000} />
    </form>
  );
}

function TaskRow({ task: t, project, checked, onCheck, act }: { task: TaskDTO; project: string; checked: boolean; onCheck: (on: boolean) => void; act: Act }) {
  const [view, setView] = useState<null | "log" | "diff">(null);
  const [detail, setDetail] = useState<{ log: string; diff: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // Mở log: tải ngay, và tải lại mỗi 3 giây khi việc đang chạy
  useEffect(() => {
    if (!view) return;
    let stop = false;
    const load = async () => {
      const r = await getTaskDetail(t.id);
      if (!stop && alive.current && r.ok) setDetail(r.data);
    };
    void load();
    const timer = t.status === "running" ? setInterval(load, 3000) : undefined;
    return () => { stop = true; if (timer) clearInterval(timer); };
  }, [view, t.id, t.status, t.updatedAt]);

  const canView = ["running", "review", "failed", "done"].includes(t.status);
  return (
    <li className="flex gap-3 rounded-lg border bg-background/50 p-3">
      <div className="pt-0.5">
        {SELECTABLE.includes(t.status) && <input type="checkbox" className="size-4" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Chọn: ${t.title}`} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full border px-2 py-0.5 text-muted-foreground">{project}</span>
          <span className={cn("font-semibold", PRIORITY_TONE[t.priority])}>{PRIORITY_LABELS[t.priority]}</span>
          <span className={cn("rounded-full px-2 py-0.5 font-semibold", STATUS_TONE[t.status])}>{t.status === "running" && <Loader2 className="mr-1 inline size-3 animate-spin" />}{STATUS_LABELS[t.status]}</span>
          {t.source === "ai" && <span className="rounded-full border px-2 py-0.5 text-muted-foreground">AI đề xuất</span>}
          {t.prUrl && <a href={t.prUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">Mở PR <ExternalLink className="size-3" /></a>}
          {t.branch && t.status === "review" && !t.prUrl && <span className="rounded-full border px-2 py-0.5 font-mono text-muted-foreground">{t.branch}</span>}
        </div>
        {t.description && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{t.description}</p>}
        {t.result && <p className={cn("mt-1 whitespace-pre-wrap text-xs", t.status === "failed" ? "text-destructive" : "")}>{t.result}</p>}
        {t.pushNote && <p className="mt-1 text-xs text-muted-foreground">{t.pushNote}</p>}
        {t.stat && <pre className="mt-1 overflow-x-auto rounded-md bg-muted p-2 text-[11px]">{t.stat}</pre>}
        {view && <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/50 p-2 text-[11px]">{(view === "log" ? detail?.log : detail?.diff) || (detail ? "(trống)" : "Đang tải…")}</pre>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {canView && <Button variant="outline" size="sm" onClick={() => setView(view === "log" ? null : "log")}>Log</Button>}
        {t.status === "review" && <Button variant="outline" size="sm" onClick={() => setView(view === "diff" ? null : "diff")}>Diff</Button>}
        {t.status === "review" && <Button size="sm" onClick={() => act(() => markDone(t.id))}>Đã xem xong</Button>}
        {SELECTABLE.slice(0, 2).includes(t.status) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const title = prompt("Tiêu đề", t.title);
              if (title === null) return;
              const description = prompt("Mô tả", t.description);
              if (description === null) return;
              act(() => editTask({ id: t.id, title, description, priority: t.priority }));
            }}
          >
            Sửa
          </Button>
        )}
        {REJECTABLE.includes(t.status) && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => act(() => rejectTask(t.id))}>Từ chối</Button>}
        {["done", "rejected", "failed"].includes(t.status) && <Button variant="ghost" size="icon" aria-label="Xóa việc" onClick={() => act(() => deleteTask(t.id))}><Trash2 className="size-4" /></Button>}
      </div>
    </li>
  );
}
