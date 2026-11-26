"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Bot, CheckCheck, Loader2, Pause, Play, Plus, RefreshCw, Settings2, Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/core/errors";
import {
  PRIORITY_LABELS,
  SELECTABLE,
  STATUS_ORDER,
  type AccountDTO,
  type AutopilotPriority,
  type ProjectDTO,
  type Snapshot,
} from "../model";
import { TaskCard, type Act } from "./task-card";
import { AccountsPanel } from "./accounts-panel";
import { addProject, addTask, approveTasks, deleteProject, refreshSnapshot, requestScan, setPause, updateProject } from "../actions";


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
  const projectById = useMemo(() => Object.fromEntries(snap.projects.map((p) => [p.id, p])), [snap.projects]);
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

      <Projects projects={snap.projects} accounts={snap.accounts} act={act} />

      <AccountsPanel accounts={snap.accounts} act={act} />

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
            <TaskCard key={t.id} task={t} project={projectById[t.projectId]} projectName={projectName[t.projectId] ?? "?"} checked={chosen.has(t.id)} onCheck={(on) => toggle(t.id, on)} act={act} />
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


/** Chọn tài khoản GitHub cho dự án; trống = đăng nhập GitHub sẵn có trên máy worker */
function GithubSelect({ accounts, value, onChange, className }: { accounts: AccountDTO[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <select className={cn(inputCls, className)} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Tài khoản GitHub của dự án">
      <option value="">GitHub mặc định của máy worker</option>
      {accounts.filter((a) => a.kind === "github").map((a) => <option key={a.id} value={a.id}>{a.label}{a.login ? ` (@${a.login})` : ""}</option>)}
    </select>
  );
}

function Projects({ projects, accounts, act }: { projects: ProjectDTO[]; accounts: AccountDTO[]; act: Act }) {
  const [source, setSource] = useState("");
  const [name, setName] = useState("");
  const [github, setGithub] = useState("");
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
              {" · GitHub: "}{accounts.find((a) => a.id === p.githubAccountId)?.label ?? "mặc định của máy worker"}
            </p>
            {p.error && <p className="mt-1 text-xs text-destructive">{p.error}</p>}
            {editing === p.id && <ProjectEditor project={p} accounts={accounts} act={act} done={() => setEditing(null)} />}
          </li>
        ))}
        {projects.length === 0 && <li className="text-sm text-muted-foreground">Chưa có dự án. Nhập đường dẫn git repo trên máy worker (vd. /home/autopilot/it-tool-hub) hoặc URL git.</li>}
      </ul>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addProject({ source, name, githubAccountId: github || null }), () => { setSource(""); setName(""); });
        }}
      >
        <input className={cn(inputCls, "min-w-56 flex-1")} placeholder="Đường dẫn repo trên worker hoặc URL git" value={source} onChange={(e) => setSource(e.target.value)} required maxLength={500} />
        <input className={cn(inputCls, "w-44")} placeholder="Tên (tuỳ chọn)" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <GithubSelect accounts={accounts} value={github} onChange={setGithub} className="w-56" />
        <Button type="submit"><Plus className="size-4" /> Thêm dự án</Button>
      </form>
    </section>
  );
}

function ProjectEditor({ project, accounts, act, done }: { project: ProjectDTO; accounts: AccountDTO[]; act: Act; done: () => void }) {
  const [name, setName] = useState(project.name);
  const [checks, setChecks] = useState(project.checks.join("\n"));
  const [setup, setSetup] = useState(project.setup);
  const [push, setPush] = useState(project.push);
  const [pr, setPr] = useState(project.pr);
  const [autoScan, setAutoScan] = useState(project.autoScan);
  const [github, setGithub] = useState(project.githubAccountId ?? "");

  return (
    <form
      className="mt-3 space-y-3 rounded-lg border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => updateProject({ id: project.id, name, checks: checks.split("\n").map((c) => c.trim()).filter(Boolean), setup, push, pr, autoScan, githubAccountId: github || null }), done);
      }}
    >
      <label className="block text-xs font-medium">Tên<input className={cn(inputCls, "mt-1 w-full")} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
      <label className="block text-xs font-medium">
        Lệnh kiểm tra (mỗi dòng một lệnh; Claude phải qua hết mới commit)
        <textarea className={cn(inputCls, "mt-1 h-24 w-full py-2 font-mono text-xs")} value={checks} onChange={(e) => setChecks(e.target.value)} placeholder={"npm run typecheck\nnpm test"} />
      </label>
      <label className="block text-xs font-medium">Lệnh cài đặt trước khi làm (tuỳ chọn, vd. npm ci)<input className={cn(inputCls, "mt-1 w-full font-mono text-xs")} value={setup} onChange={(e) => setSetup(e.target.value)} maxLength={300} /></label>
      <p className="text-xs text-muted-foreground">Các lệnh này chạy trên máy worker. Chỉ người có vai trò điều khiển Autopilot mới sửa được.</p>
      <label className="block text-xs font-medium">
        Tài khoản GitHub (clone, push và mở PR)
        <GithubSelect accounts={accounts} value={github} onChange={setGithub} className="mt-1 w-full" />
      </label>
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
