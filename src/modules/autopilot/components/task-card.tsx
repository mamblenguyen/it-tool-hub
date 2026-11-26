"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, CircleDashed, ExternalLink, FileCode2, GitBranch, Loader2, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/core/errors";
import {
  PRIORITY_LABELS,
  REJECTABLE,
  SELECTABLE,
  STATUS_LABELS,
  isNoneText,
  parseDiffStat,
  parseReport,
  type AutopilotPriority,
  type AutopilotStatus,
  type ProjectDTO,
  type Snapshot,
  type TaskDTO,
} from "../model";
import { deleteTask, editTask, getTaskDetail, markDone, rejectTask } from "../actions";
import { MarkdownLite } from "./markdown-lite";

export type Act = <T extends Snapshot>(fn: () => Promise<ActionResult<T>>, after?: (d: T) => void) => void;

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

/** Khối có thể thu gọn */
function Fold({ title, children, defaultOpen = false, tone }: { title: string; children: ReactNode; defaultOpen?: boolean; tone?: "warn" }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn("rounded-lg border", tone === "warn" ? "border-amber-500/40 bg-amber-500/5" : "bg-card")}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium" aria-expanded={open}>
        <span className="flex items-center gap-2">{tone === "warn" && <AlertTriangle className="size-4 text-amber-600 dark:text-amber-300" />}{title}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t px-3 py-2.5">{children}</div>}
    </div>
  );
}

function Stat({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card px-3 py-2.5">
      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{icon}{label}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
}

/** Kết quả của một việc đã làm xong: nói rõ đã làm gì, kiểm tra gì, chưa kiểm chứng gì và bạn cần làm gì tiếp. */
function ReviewPanel({ task: t, project }: { task: TaskDTO; project?: ProjectDTO }) {
  const pushed = t.pushNote.startsWith("Đã push");
  const diff = parseDiffStat(t.stat);
  const sections = parseReport(t.result);
  const unverified = sections.find((s) => /chưa kiểm chứng/i.test(s.title));
  const rest = sections.filter((s) => s !== unverified);
  const checks = project?.checks ?? [];

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="size-4 shrink-0" /> Claude đã làm xong{checks.length ? " và qua các lệnh kiểm tra" : ""}
        </p>
        <p className="mt-1 text-sm text-emerald-900/80 dark:text-emerald-100/80">
          {t.prUrl
            ? "Đã đẩy lên GitHub và mở Pull Request. Việc của bạn: xem thay đổi, rồi bấm Merge trên GitHub nếu hài lòng. Hệ thống không tự merge."
            : pushed
              ? "Đã đẩy nhánh lên GitHub nhưng chưa có Pull Request. Hãy mở PR từ nhánh này trên GitHub để xem và merge."
              : "Thay đổi mới chỉ nằm trong một nhánh trên máy worker, chưa đẩy lên GitHub (dự án chưa bật push)."}
        </p>
        {t.prUrl && (
          <Button asChild size="sm" className="mt-2">
            <a href={t.prUrl} target="_blank" rel="noopener noreferrer">Xem Pull Request trên GitHub <ExternalLink className="size-3.5" /></a>
          </Button>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <Stat icon={<ShieldCheck className="size-3.5" />} label="Kiểm tra">
          {checks.length ? (
            <ul className="space-y-0.5">
              {checks.map((c) => <li key={c} className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" /><code className="break-all font-mono text-xs">{c}</code></li>)}
            </ul>
          ) : <span className="text-muted-foreground">Dự án chưa cấu hình lệnh kiểm tra</span>}
        </Stat>
        <Stat icon={<FileCode2 className="size-3.5" />} label="Thay đổi">
          {diff ? (
            <p><strong>{diff.fileCount}</strong> file · <span className="font-semibold text-emerald-600 dark:text-emerald-300">+{diff.insertions}</span> <span className="font-semibold text-destructive">−{diff.deletions}</span></p>
          ) : <span className="text-muted-foreground">Không có số liệu</span>}
        </Stat>
        <Stat icon={<GitBranch className="size-3.5" />} label="Nhánh">
          <code className="break-all font-mono text-xs">{t.branch || "—"}</code>
          <p className="mt-0.5 text-xs text-muted-foreground">{pushed ? "Đã có trên GitHub" : "Chỉ ở máy worker"}</p>
        </Stat>
      </div>

      {unverified && !isNoneText(unverified.body) && (
        <Fold title="Chưa kiểm chứng: cần bạn tự thử" tone="warn" defaultOpen>
          <MarkdownLite text={unverified.body} />
        </Fold>
      )}

      {diff && diff.files.length > 0 && (
        <Fold title={`File đã thay đổi (${diff.files.length})`} defaultOpen={diff.files.length <= 6}>
          <ul className="space-y-1.5">
            {diff.files.map((f) => (
              <li key={f.path} className="flex items-center gap-3 text-xs">
                <code className="min-w-0 flex-1 break-all font-mono">{f.path}</code>
                {f.binary ? <span className="shrink-0 text-muted-foreground">nhị phân</span> : (
                  <>
                    <span className="flex h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className="bg-emerald-500" style={{ width: `${f.changes ? (f.plus / f.changes) * 100 : 0}%` }} />
                      <span className="bg-destructive" style={{ width: `${f.changes ? (f.minus / f.changes) * 100 : 0}%` }} />
                    </span>
                    <span className="w-16 shrink-0 text-right tabular-nums"><span className="text-emerald-600 dark:text-emerald-300">+{f.plus}</span> <span className="text-destructive">−{f.minus}</span></span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Fold>
      )}

      {rest.length > 0 && (
        <Fold title="Báo cáo của Claude" defaultOpen>
          <div className="space-y-3">
            {rest.map((s, i) => (
              <div key={i}>
                {s.title && <p className="mb-1 text-sm font-semibold">{s.title}</p>}
                <MarkdownLite text={s.body} />
              </div>
            ))}
          </div>
        </Fold>
      )}
    </div>
  );
}

export function TaskCard({ task: t, project, projectName, checked, onCheck, act }: { task: TaskDTO; project?: ProjectDTO; projectName?: string; checked: boolean; onCheck: (on: boolean) => void; act: Act }) {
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
  const editable = t.status === "proposed" || t.status === "todo";

  return (
    <li className="flex gap-3 rounded-xl border bg-background/50 p-4">
      <div className="pt-0.5">
        {SELECTABLE.includes(t.status) && <input type="checkbox" className="size-4" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Chọn: ${t.title}`} />}
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <p className="text-[15px] font-semibold leading-snug">{t.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            {projectName && <span className="rounded-full border px-2 py-0.5 text-muted-foreground">{projectName}</span>}
            <span className={cn("font-semibold", PRIORITY_TONE[t.priority])}>Ưu tiên {PRIORITY_LABELS[t.priority].toLowerCase()}</span>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", STATUS_TONE[t.status])}>
              {t.status === "running" && <Loader2 className="size-3 animate-spin" />}{STATUS_LABELS[t.status]}
            </span>
            {t.source === "ai" && <span className="rounded-full border px-2 py-0.5 text-muted-foreground">AI đề xuất</span>}
          </div>
        </div>

        {t.status === "review" && <ReviewPanel task={t} project={project} />}

        {t.status === "failed" && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><XCircle className="size-4" /> Không hoàn thành{t.attempts ? ` (đã thử ${t.attempts} lần)` : ""}</p>
            {t.result && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-destructive/90">{t.result}</p>}
            <p className="mt-1.5 text-xs text-muted-foreground">Không có gì bị đẩy lên GitHub. Bấm Log để xem Claude đã làm gì, sửa yêu cầu rồi tick và xác nhận lại.</p>
          </div>
        )}

        {t.status === "running" && (
          <p className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            <Loader2 className="size-4 shrink-0 animate-spin" /> Claude đang làm việc này. Bấm Log để xem tiến trình trực tiếp.
          </p>
        )}
        {t.status === "approved" && (
          <p className="flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-800 dark:text-sky-200">
            <CircleDashed className="size-4 shrink-0" /> Đã xác nhận. Worker sẽ tự nhận khi rảnh, bạn không cần làm gì thêm.
          </p>
        )}
        {t.status === "done" && t.result && <Fold title="Báo cáo đã lưu"><MarkdownLite text={t.result} /></Fold>}

        {t.description && (
          editable || t.status === "approved" || t.status === "running"
            ? <div className="rounded-lg border bg-card px-3 py-2"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Yêu cầu</p><MarkdownLite text={t.description} /></div>
            : <Fold title="Yêu cầu ban đầu"><MarkdownLite text={t.description} /></Fold>
        )}

        {view && (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/50 p-3 font-mono text-[11px] leading-relaxed">
            {(view === "log" ? detail?.log : detail?.diff) || (detail ? "(trống)" : "Đang tải…")}
          </pre>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-stretch gap-1.5">
        {t.status === "review" && <Button size="sm" onClick={() => act(() => markDone(t.id))}>Đã xem xong</Button>}
        {canView && <Button variant="outline" size="sm" onClick={() => setView(view === "log" ? null : "log")}>{view === "log" ? "Ẩn log" : "Log"}</Button>}
        {t.status === "review" && <Button variant="outline" size="sm" onClick={() => setView(view === "diff" ? null : "diff")}>{view === "diff" ? "Ẩn diff" : "Diff"}</Button>}
        {editable && (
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
        {["done", "rejected", "failed"].includes(t.status) && <Button variant="ghost" size="sm" aria-label="Xóa việc" onClick={() => act(() => deleteTask(t.id))}><Trash2 className="size-4" /></Button>}
      </div>
    </li>
  );
}
