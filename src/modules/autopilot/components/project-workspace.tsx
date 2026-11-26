"use client";

import { useMemo, useState } from "react";
import { CheckCheck, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABELS, type AccountDTO, type AutopilotPriority, type AutopilotStatus, type ProjectDTO, type ReportDTO, type TaskDTO } from "../model";
import { addTask, approveTasks, deleteProject, requestScan } from "../actions";
import { TaskCard, type Act } from "./task-card";
import { MarkdownLite } from "./markdown-lite";
import { ProjectSettings, inputCls } from "./project-settings";

type TabKey = "todo" | "queued" | "running" | "review" | "done" | "failed" | "report" | "settings";

const TASK_TABS: { key: TabKey; label: string; statuses: AutopilotStatus[]; empty: string }[] = [
  { key: "todo", label: "Cần duyệt", statuses: ["proposed", "todo"], empty: "Chưa có việc nào chờ bạn duyệt. Bấm “Thêm việc”, hoặc “Quét ngay” để Claude đề xuất." },
  { key: "queued", label: "Hàng đợi", statuses: ["approved"], empty: "Không có việc nào đang xếp hàng. Việc bạn đã xác nhận sẽ hiện ở đây cho tới khi worker nhận." },
  { key: "running", label: "Đang làm", statuses: ["running"], empty: "Claude chưa làm việc nào." },
  { key: "review", label: "Chờ xem", statuses: ["review"], empty: "Chưa có việc nào xong đang chờ bạn xem và merge." },
  { key: "done", label: "Đã xong", statuses: ["done"], empty: "Chưa có việc nào hoàn tất." },
  { key: "failed", label: "Lỗi / Bỏ qua", statuses: ["failed", "rejected"], empty: "Không có việc nào lỗi hoặc bị từ chối." },
];
/** Tab có ô tick để xác nhận chạy (khớp SELECTABLE: proposed, todo, failed, rejected) */
const SELECT_TABS: TabKey[] = ["todo", "failed"];

const STATE_TONE = {
  READY: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  ERROR: "bg-destructive/15 text-destructive",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
};

function AddTask({ projectId, act, done }: { projectId: string; act: Act; done: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<AutopilotPriority>("medium");
  return (
    <form
      className="mb-4 space-y-2 rounded-lg border bg-background/60 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => addTask({ projectId, title, description, priority }), () => { setTitle(""); setDescription(""); done(); });
      }}
    >
      <input className={cn(inputCls, "w-full")} placeholder="Việc cần làm (vd. Thêm validate email ở form đăng ký)" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
      <textarea className={cn(inputCls, "h-20 w-full py-2")} placeholder="Mô tả chi tiết (tuỳ chọn): file liên quan, tiêu chí hoàn thành…" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={8000} />
      <div className="flex flex-wrap items-center gap-2">
        <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as AutopilotPriority)} aria-label="Ưu tiên">
          {(Object.keys(PRIORITY_LABELS) as AutopilotPriority[]).map((k) => <option key={k} value={k}>Ưu tiên {PRIORITY_LABELS[k].toLowerCase()}</option>)}
        </select>
        <Button type="submit" size="sm">Thêm vào “Cần duyệt”</Button>
        <Button type="button" variant="ghost" size="sm" onClick={done}>Hủy</Button>
      </div>
    </form>
  );
}

export function ProjectWorkspace({
  project,
  tasks,
  reports,
  accounts,
  act,
  pending,
  onDeleted,
}: {
  project: ProjectDTO;
  tasks: TaskDTO[];
  reports: ReportDTO[];
  accounts: AccountDTO[];
  act: Act;
  pending: boolean;
  onDeleted: () => void;
}) {
  const byTab = useMemo(() => {
    const m = {} as Record<string, TaskDTO[]>;
    for (const tab of TASK_TABS) m[tab.key] = tasks.filter((t) => tab.statuses.includes(t.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return m;
  }, [tasks]);

  // Mở sẵn tab đáng chú ý nhất: đang làm → chờ xem → cần duyệt
  const [tab, setTab] = useState<TabKey>(() => (byTab.running.length ? "running" : byTab.review.length ? "review" : "todo"));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");

  const ready = project.state === "READY";
  const list = useMemo(() => byTab[tab] ?? [], [byTab, tab]);
  const selectable = SELECT_TABS.includes(tab);
  const chosen = useMemo(() => new Set([...selected].filter((id) => list.some((t) => t.id === id))), [selected, list]);
  const allChosen = list.length > 0 && chosen.size === list.length;
  const projectReports = reports.filter((r) => r.projectId === project.id);
  const github = accounts.find((a) => a.id === project.githubAccountId)?.label ?? "GitHub mặc định của máy worker";

  const toggle = (id: string, on: boolean) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const tabs: { key: TabKey; label: string; count?: number; alert?: boolean }[] = [
    ...TASK_TABS.map((t) => ({ key: t.key, label: t.label, count: byTab[t.key].length, alert: (t.key === "review" || t.key === "failed") && byTab[t.key].length > 0 })),
    { key: "report", label: "Báo cáo", count: projectReports.length },
    { key: "settings", label: "Cài đặt" },
  ];

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
            <span className="truncate">{project.name}</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", STATE_TONE[project.state])}>
              {project.state === "READY" ? project.baseBranch : project.state === "ERROR" ? "Lỗi" : "Đang chờ worker kiểm tra…"}
            </span>
          </h2>
          <p className="truncate text-xs text-muted-foreground" title={project.path || project.source}>
            {project.path || project.source}
            {ready && <> · {github} · {project.push ? `tự push${project.pr ? " + PR" : ""}` : "chỉ commit local"}</>}
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={!ready || project.scanPending} onClick={() => act(() => requestScan(project.id))}>
          <RefreshCw className={cn("size-3.5", project.scanPending && "animate-spin")} /> {project.scanPending ? "Đang chờ quét…" : "Quét ngay"}
        </Button>
      </header>

      {!ready ? (
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {project.state === "PENDING" ? (
            <p className="text-sm text-muted-foreground">Worker đang kiểm tra dự án này (clone repo nếu là URL). Sau vài giây dự án sẽ sẵn sàng, bạn không cần làm gì.</p>
          ) : (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{project.error || "Worker không dùng được dự án này."}</p>
          )}
          <Button variant="outline" size="sm" className="text-destructive" onClick={() => confirm(`Xóa "${project.name}" khỏi Autopilot?`) && act(() => deleteProject(project.id), onDeleted)}>
            <Trash2 className="size-4" /> Xóa dự án này
          </Button>
        </div>
      ) : (
        <>
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b px-2" role="tablist" aria-label="Trạng thái việc">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => { setTab(t.key); setAdding(false); }}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors",
                  tab === t.key ? "text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.key === "running" && byTab.running.length > 0 && <Loader2 className="size-3 animate-spin text-amber-600 dark:text-amber-300" />}
                {t.label}
                {t.count !== undefined && t.count > 0 && (
                  <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", t.alert ? (t.key === "failed" ? "bg-destructive/15 text-destructive" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300") : "bg-muted text-muted-foreground")}>{t.count}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-4" role="tabpanel">
            {notice && <p className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}

            {tab === "settings" && <ProjectSettings key={project.id} project={project} accounts={accounts} act={act} onDeleted={onDeleted} />}

            {tab === "report" && (
              <div className="mx-auto max-w-3xl space-y-4">
                {projectReports.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Chưa có báo cáo. Bấm “Quét ngay” hoặc chờ giờ quét tự động hằng ngày.</p>}
                {projectReports.map((r, i) => (
                  <article key={r.id} className="rounded-lg border bg-background/50 p-4">
                    <p className="mb-2 text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString("vi-VN")} · {r.added} việc được đề xuất{i === 0 ? " · mới nhất" : ""}</p>
                    <MarkdownLite text={r.text} />
                  </article>
                ))}
              </div>
            )}

            {TASK_TABS.some((t) => t.key === tab) && (
              <>
                {tab === "todo" && (adding ? <AddTask projectId={project.id} act={act} done={() => setAdding(false)} /> : (
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">Tick các việc muốn Claude làm rồi bấm “Xác nhận thực hiện” ở cuối.</p>
                    <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus className="size-3.5" /> Thêm việc</Button>
                  </div>
                ))}
                {selectable && list.length > 0 && (
                  <label className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={allChosen} onChange={(e) => setSelected(e.target.checked ? new Set(list.map((t) => t.id)) : new Set())} /> Chọn tất cả ({list.length})
                  </label>
                )}
                <ul className="space-y-2.5">
                  {list.map((t) => <TaskCard key={t.id} task={t} project={project} checked={chosen.has(t.id)} onCheck={(on) => toggle(t.id, on)} act={act} />)}
                  {list.length === 0 && !(tab === "todo" && adding) && <li className="py-10 text-center text-sm text-muted-foreground">{TASK_TABS.find((t) => t.key === tab)?.empty}</li>}
                </ul>
              </>
            )}
          </div>

          {selectable && (
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t bg-card px-4 py-3">
              <span className="text-sm text-muted-foreground">{chosen.size ? `Đã chọn ${chosen.size} việc` : "Chưa chọn việc nào"}</span>
              <Button
                disabled={!chosen.size || pending}
                onClick={() =>
                  act(
                    () => approveTasks([...chosen]),
                    (d) => {
                      setSelected(new Set());
                      setNotice(`Đã xác nhận ${d.approved} việc. Chúng nằm ở tab “Hàng đợi”, worker sẽ tự làm, bạn có thể đóng trang.`);
                      setTimeout(() => setNotice(""), 8000);
                    },
                  )
                }
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />} Xác nhận thực hiện
              </Button>
            </footer>
          )}
        </>
      )}
    </section>
  );
}
