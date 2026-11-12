"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, CheckCircle2, ChevronDown, ChevronUp, ClipboardCopy, Columns2, FileDiff, FileText, Loader2, MessageSquare, Printer, Rows3, Upload, X } from "lucide-react";
import { compareDocuments, type Category, type Change, type ChangeKind, type CompareResult, type Row, type Segment, type Severity } from "./compare";
import type { Review, ReviewStatus } from "./export";
import { ACCEPTED_TYPES, documentFormat, readDocument } from "./lib";
import type { ParagraphStyle } from "./model";
import { DEFAULT_OPTIONS, type CompareOptions } from "./text";

/* ------------------------------- Nhãn & màu ------------------------------- */

const SEVERITY: Record<Severity, { label: string; dot: string; chip: string }> = {
  major: { label: "Quan trọng", dot: "bg-red-500", chip: "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" },
  normal: { label: "Thường", dot: "bg-sky-500", chip: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300" },
  minor: { label: "Nhỏ", dot: "bg-slate-400", chip: "border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300" },
};
const KIND: Record<ChangeKind, string> = { insert: "Thêm", delete: "Xoá", replace: "Sửa", move: "Chuyển chỗ" };
const CATEGORY: Record<Category, string> = { money: "Số tiền", date: "Ngày tháng", percent: "Tỷ lệ", duration: "Thời hạn", number: "Con số", obligation: "Nghĩa vụ", party: "Các bên" };
const STATUS: Array<{ value: Exclude<ReviewStatus, "new">; label: string; active: string }> = [
  { value: "reviewed", label: "Đã xem", active: "border-slate-500 bg-slate-600 text-white" },
  { value: "accepted", label: "Chấp nhận", active: "border-emerald-600 bg-emerald-600 text-white" },
  { value: "discuss", label: "Cần trao đổi", active: "border-amber-500 bg-amber-500 text-white" },
];

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const fileSignature = (file: File) => `${file.name}|${file.size}|${file.lastModified}`;
const REVIEW_STORAGE = "doc-compare-reviews:";

function loadReviews(key: string): Record<number, Review> {
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE + key);
    return raw ? (JSON.parse(raw) as Record<number, Review>) : {};
  } catch {
    return {};
  }
}

function saveReviews(key: string, reviews: Record<number, Review>) {
  try {
    window.localStorage.setItem(REVIEW_STORAGE + key, JSON.stringify(reviews));
  } catch {
    // Trình duyệt chặn lưu trữ: trạng thái duyệt chỉ giữ trong phiên hiện tại.
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* --------------------------------- Ô chọn file --------------------------------- */

function FileDrop({ label, hint, file, onFile, onClear, disabled }: { label: string; hint: string; file: File | null; onFile: (file: File) => void; onClear: () => void; disabled: boolean }) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const format = file ? documentFormat(file) : null;
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const dropped = event.dataTransfer.files[0];
        if (dropped && !disabled) onFile(dropped);
      }}
      className={`relative flex min-h-[132px] flex-col justify-center rounded-2xl border-2 border-dashed p-4 transition ${over ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30" : file ? "border-indigo-300 bg-card dark:border-indigo-800" : "border-border bg-muted/30"}`}
    >
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{label}</div>
      {file ? (
        <div className="mt-2 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground" title={file.name}>
              {file.name}
            </div>
            <div className="text-xs text-muted-foreground">
              {format?.toUpperCase()} · {formatSize(file.size)}
            </div>
          </div>
          <button type="button" disabled={disabled} onClick={onClear} aria-label={`Bỏ ${file.name}`} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-accent disabled:opacity-50">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} className="mt-2 flex items-center gap-3 text-left">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-medium text-foreground">Kéo thả hoặc bấm để chọn file</div>
            <div className="text-xs text-muted-foreground">{hint}</div>
          </div>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) onFile(picked);
          event.target.value = "";
        }}
      />
    </div>
  );
}

/* ------------------------------- Hiển thị nội dung ------------------------------- */

function Segments({ segments, activeId, anchor }: { segments: Segment[]; activeId: number | null; anchor: boolean }) {
  const seen = new Set<number>();
  return (
    <>
      {segments.map((segment, index) => {
        const first = segment.changeId !== undefined && !seen.has(segment.changeId);
        if (segment.changeId !== undefined) seen.add(segment.changeId);
        const active = segment.changeId !== undefined && segment.changeId === activeId;
        const style =
          segment.op === "delete"
            ? "rounded-sm bg-red-100 text-red-800 line-through decoration-red-500/70 dark:bg-red-950/60 dark:text-red-200"
            : segment.op === "insert"
              ? "rounded-sm bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "";
        return (
          <Fragment key={index}>
            {segment.paragraphStart && index > 0 ? <span className="block h-2" aria-hidden /> : index > 0 ? " " : null}
            <span data-change={anchor && first ? segment.changeId : undefined} className={`${style} ${active ? "outline outline-2 outline-offset-1 outline-indigo-500" : ""}`}>
              {segment.text}
            </span>
          </Fragment>
        );
      })}
    </>
  );
}

const paragraphClass = (style?: ParagraphStyle) =>
  [style?.bold || style?.heading ? "font-semibold" : "", style?.align === "center" ? "text-center" : style?.align === "right" ? "text-right" : style?.align === "justify" ? "text-justify" : ""].join(" ");

function TableView({ row, side, activeId }: { row: Extract<Row, { blockKind: "table" }>; side: "left" | "right" | "unified"; activeId: number | null }) {
  const columns = Math.max(1, ...row.rows.map((r) => r.cells.length));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <tbody>
          {row.rows.map((tableRow, r) => {
            const missing = (side === "left" && tableRow.kind === "inserted") || (side === "right" && tableRow.kind === "deleted");
            return (
              <tr key={r} className={missing ? "bg-muted/60" : ""}>
                {Array.from({ length: columns }, (_, c) => {
                  const cell = tableRow.cells[c];
                  const segments = cell ? (side === "unified" ? cell.unified : side === "left" ? cell.left : cell.right) : null;
                  return (
                    <td key={c} className={`border border-border px-2 py-1 align-top ${cell?.changed && !missing ? "bg-amber-50/60 dark:bg-amber-950/20" : ""}`}>
                      {segments && !missing ? <Segments segments={segments} activeId={activeId} anchor={side !== "left" || tableRow.kind === "deleted"} /> : missing ? <span className="text-xs text-muted-foreground">—</span> : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const ROW_TINT: Record<Row["kind"], string> = {
  equal: "",
  modified: "border-l-amber-400",
  inserted: "border-l-emerald-500",
  deleted: "border-l-red-500",
  "moved-from": "border-l-violet-500",
  "moved-to": "border-l-violet-500",
};

function RowView({ row, view, activeId, onJump }: { row: Row; view: "split" | "unified"; activeId: number | null; onJump: (rowId: number) => void }) {
  const changed = row.kind !== "equal";
  const shell = `group relative border-l-4 ${changed ? ROW_TINT[row.kind] : "border-l-transparent"} pl-3`;
  const label = changed ? <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{row.location}</div> : null;
  const movedBadge =
    row.blockKind === "paragraph" && row.moveRef ? (
      <button type="button" onClick={() => onJump(row.moveRef!)} className="mb-1 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700 hover:bg-violet-200 dark:bg-violet-950 dark:text-violet-300">
        {row.kind === "moved-from" ? "Đã chuyển đi — xem vị trí mới ↓" : "Chuyển từ vị trí cũ — xem ↑"}
      </button>
    ) : null;

  if (view === "unified") {
    return (
      <div id={`row-${row.id}`} className={`${shell} py-1.5`}>
        {label}
        {movedBadge}
        {row.blockKind === "table" ? <TableView row={row} side="unified" activeId={activeId} /> : <p className={`leading-relaxed ${paragraphClass(row.rightStyle ?? row.leftStyle)}`}><Segments segments={row.unified} activeId={activeId} anchor /></p>}
      </div>
    );
  }

  return (
    <div id={`row-${row.id}`} className={`${shell} grid grid-cols-1 gap-x-6 gap-y-1 py-1.5 sm:grid-cols-2`}>
      {changed && <div className="sm:col-span-2">{label}</div>}
      {row.blockKind === "table" ? (
        <>
          <TableView row={row} side="left" activeId={activeId} />
          <TableView row={row} side="right" activeId={activeId} />
        </>
      ) : (
        <>
          <div className={`leading-relaxed ${paragraphClass(row.leftStyle)} ${row.left ? "" : "rounded-md bg-muted/50"}`}>
            {row.kind === "moved-from" && movedBadge}
            {row.left ? <Segments segments={row.left} activeId={activeId} anchor={!row.right} /> : <span className="block min-h-[1.5rem]" />}
          </div>
          <div className={`leading-relaxed ${paragraphClass(row.rightStyle)} ${row.right ? "" : "rounded-md bg-muted/50"}`}>
            {row.kind === "moved-to" && movedBadge}
            {row.right ? <Segments segments={row.right} activeId={activeId} anchor /> : <span className="block min-h-[1.5rem]" />}
          </div>
        </>
      )}
    </div>
  );
}

/* --------------------------------- Danh sách thay đổi --------------------------------- */

const shorten = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max)}…` : text);

function ChangeItem({ change, index, active, review, onSelect, onReview }: { change: Change; index: number; active: boolean; review?: Review; onSelect: () => void; onReview: (review: Review) => void }) {
  const [noteOpen, setNoteOpen] = useState(!!review?.note);
  const status = review?.status ?? "new";
  return (
    <li id={`item-${change.id}`} className={`rounded-xl border p-3 transition ${active ? "border-indigo-400 bg-indigo-50/70 shadow-sm dark:bg-indigo-950/30" : "bg-background hover:border-indigo-200"}`}>
      <button type="button" onClick={onSelect} className="block w-full text-left">
        <div className="flex items-center gap-2 text-xs">
          <span className={`h-2 w-2 shrink-0 rounded-full ${SEVERITY[change.severity].dot}`} />
          <span className="font-semibold text-foreground">#{index + 1}</span>
          <span className="rounded border px-1.5 py-0.5 font-medium">{KIND[change.kind]}</span>
          <span className="truncate text-muted-foreground" title={change.location}>
            {change.location}
          </span>
          {status !== "new" && <CheckCircle2 className="ml-auto h-3.5 w-3.5 shrink-0 text-emerald-600" />}
        </div>
        <div className="mt-2 space-y-1 text-[13px] leading-snug">
          {change.kind === "move" ? (
            <div className="text-violet-700 dark:text-violet-300">Đoạn được chuyển chỗ: “{shorten(change.before, 100)}”</div>
          ) : (
            <>
              {change.before && <div className="text-red-700 line-through decoration-red-400/70 dark:text-red-300">{shorten(change.before)}</div>}
              {change.after && <div className="text-emerald-700 dark:text-emerald-300">{shorten(change.after)}</div>}
              {change.kind === "replace" && change.contextBefore && <div className="text-[11px] text-muted-foreground">…{shorten(change.contextBefore, 50)} [ ] {shorten(change.contextAfter, 50)}…</div>}
            </>
          )}
        </div>
        {(change.categories.length > 0 || change.severity !== "normal") && (
          <div className="mt-2 flex flex-wrap gap-1">
            <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${SEVERITY[change.severity].chip}`}>{SEVERITY[change.severity].label}</span>
            {change.categories.map((category) => (
              <span key={category} className="rounded-full border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {CATEGORY[category]}
              </span>
            ))}
          </div>
        )}
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {STATUS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => onReview({ status: status === item.value ? "new" : item.value, note: review?.note ?? "" })}
            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${status === item.value ? item.active : "hover:bg-accent"}`}
          >
            {item.label}
          </button>
        ))}
        <button type="button" onClick={() => setNoteOpen((open) => !open)} aria-label="Ghi chú" className={`ml-auto rounded-md border p-1 ${review?.note ? "text-indigo-600" : "text-muted-foreground"} hover:bg-accent`}>
          <MessageSquare className="h-3.5 w-3.5" />
        </button>
      </div>
      {noteOpen && (
        <textarea
          defaultValue={review?.note ?? ""}
          onBlur={(event) => onReview({ status, note: event.target.value })}
          placeholder="Ghi chú (vd. đề nghị giữ nguyên điều khoản cũ)…"
          rows={2}
          className="mt-2 w-full rounded-lg border bg-background px-2 py-1.5 text-xs outline-none focus:border-indigo-400"
        />
      )}
    </li>
  );
}

/* --------------------------------- Trang chính --------------------------------- */

type DisplayItem = { type: "row"; row: Row } | { type: "gap"; key: number; count: number };

export function DocCompareTool({ maxFileMb = 60, maxPages = 300 }: { maxFileMb?: number; maxPages?: number }) {
  const limits = { maxBytes: maxFileMb * 1024 * 1024, maxPages };
  const [original, setOriginal] = useState<File | null>(null);
  const [revised, setRevised] = useState<File | null>(null);
  const [options, setOptions] = useState<CompareOptions>(DEFAULT_OPTIONS);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ data: CompareResult; key: string; elapsed: number } | null>(null);
  const [view, setView] = useState<"split" | "unified">("split");
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [kindFilter, setKindFilter] = useState<ChangeKind | "all">("all");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [reviews, setReviews] = useState<Record<number, Review>>({});
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [exporting, setExporting] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const data = result?.data ?? null;
  const stale = !!result && (!original || !revised || result.key !== `${fileSignature(original)}→${fileSignature(revised)}|${JSON.stringify(options)}`);

  const visibleChanges = useMemo(
    () => (data ? data.changes.filter((c) => (severityFilter === "all" || c.severity === severityFilter) && (kindFilter === "all" || c.kind === kindFilter)) : []),
    [data, severityFilter, kindFilter],
  );
  const visibleIds = useMemo(() => new Set(visibleChanges.map((c) => c.id)), [visibleChanges]);
  const reviewedCount = data ? data.changes.filter((c) => (reviews[c.id]?.status ?? "new") !== "new").length : 0;

  const displayItems = useMemo<DisplayItem[]>(() => {
    if (!data) return [];
    if (!onlyChanges) return data.rows.map((row) => ({ type: "row", row }));
    const items: DisplayItem[] = [];
    let buffer: Row[] = [];
    const flush = () => {
      if (buffer.length === 0) return;
      const key = buffer[0].id;
      if (buffer.length <= 1 || expanded.has(key)) items.push(...buffer.map((row) => ({ type: "row" as const, row })));
      else items.push({ type: "gap", key, count: buffer.length });
      buffer = [];
    };
    for (const row of data.rows) {
      const relevant = row.changeIds.some((id) => visibleIds.has(id)) || (row.blockKind === "paragraph" && row.kind === "moved-to" && data.changes.some((c) => c.kind === "move" && c.rowId === row.id && visibleIds.has(c.id)));
      if (relevant) {
        flush();
        items.push({ type: "row", row });
      } else buffer.push(row);
    }
    flush();
    return items;
  }, [data, onlyChanges, visibleIds, expanded]);

  const select = (id: number) => {
    setActiveId(id);
    const change = data?.changes.find((c) => c.id === id);
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-change="${id}"]`) ?? (change ? document.getElementById(`row-${change.rowId}`) : null);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const step = (direction: 1 | -1) => {
    if (visibleChanges.length === 0) return;
    const index = visibleChanges.findIndex((c) => c.id === activeId);
    const next = index < 0 ? 0 : (index + direction + visibleChanges.length) % visibleChanges.length;
    select(visibleChanges[next].id);
  };
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });

  // Phím tắt: J / ↓ = thay đổi tiếp theo, K / ↑ = thay đổi trước (khi không gõ trong ô nhập).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === "j" || (event.altKey && event.key === "ArrowDown")) {
        event.preventDefault();
        stepRef.current(1);
      } else if (event.key === "k" || (event.altKey && event.key === "ArrowUp")) {
        event.preventDefault();
        stepRef.current(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const updateReview = (id: number, review: Review) => {
    if (!result) return;
    setReviews((current) => {
      const next = { ...current, [id]: review };
      saveReviews(result.key, next);
      return next;
    });
  };

  const runCompare = async () => {
    if (!original || !revised) return;
    setBusy(true);
    setError(null);
    setExpanded(new Set());
    const started = performance.now();
    try {
      setProgress("Đang đọc bản gốc…");
      const a = await readDocument(original, (info) => setProgress(`Bản gốc · trang ${info.page}/${info.total} · ${info.stage}`), limits);
      setProgress("Đang đọc bản mới…");
      const b = await readDocument(revised, (info) => setProgress(`Bản mới · trang ${info.page}/${info.total} · ${info.stage}`), limits);
      setProgress("Đang so sánh…");
      await new Promise((resolve) => setTimeout(resolve, 0));
      const compared = compareDocuments(a, b, options);
      const key = `${fileSignature(original)}→${fileSignature(revised)}|${JSON.stringify(options)}`;
      setResult({ data: compared, key, elapsed: (performance.now() - started) / 1000 });
      setReviews(loadReviews(key));
      setActiveId(null);
      setSeverityFilter("all");
      setKindFilter("all");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể so sánh hai tài liệu.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const baseName = (original?.name ?? "tai-lieu").replace(/\.(docx|pdf)$/i, "");

  const exportTrackChanges = async () => {
    if (!data) return;
    setExporting("track");
    try {
      const { buildTrackChangesDocx } = await import("./export");
      download(await buildTrackChangesDocx(data), `${baseName}-so-sanh-track-changes.docx`);
    } finally {
      setExporting(null);
    }
  };

  const exportReport = async () => {
    if (!data) return;
    setExporting("report");
    try {
      const { buildReportDocx } = await import("./export");
      download(await buildReportDocx(data, reviews), `${baseName}-bao-cao-so-sanh.docx`);
    } finally {
      setExporting(null);
    }
  };

  const copyList = async () => {
    if (!data) return;
    const { changesAsText } = await import("./export");
    try {
      await navigator.clipboard.writeText(changesAsText(data, reviews, visibleIds));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Trình duyệt không cho phép sao chép. Hãy dùng nút xuất báo cáo.");
    }
  };

  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-xs font-medium transition ${active ? "border-indigo-500 bg-indigo-600 text-white" : "bg-background hover:bg-accent"}`;

  return (
    <main className="mx-auto max-w-[1500px] px-4 py-6 md:px-8">
      <section className="rounded-3xl border bg-gradient-to-br from-indigo-500/10 via-sky-500/5 to-emerald-500/10 p-6 shadow-sm print:hidden">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-indigo-700 dark:text-indigo-300">So sánh tài liệu</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">So sánh 2 phiên bản tài liệu</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Tìm chính xác chỗ bị thêm, xoá, sửa giữa bản gốc và bản đối tác gửi lại — kể cả khi họ không bật Track Changes hay gửi lại dạng PDF. Số tiền, ngày tháng, tỷ lệ và các từ đổi nghĩa (“được/không được”, “Bên A/Bên B”) được đánh dấu quan trọng. Tài liệu được xử lý ngay trên trình duyệt, không tải lên máy chủ.
        </p>
      </section>

      <section className="mt-6 rounded-3xl border bg-card p-5 shadow-sm print:hidden">
        <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          <FileDrop label="Bản gốc" hint="DOCX hoặc PDF (cả bản scan)" file={original} onFile={setOriginal} onClear={() => setOriginal(null)} disabled={busy} />
          <button
            type="button"
            disabled={busy || (!original && !revised)}
            onClick={() => {
              setOriginal(revised);
              setRevised(original);
            }}
            title="Đổi chỗ 2 bản"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border bg-background text-muted-foreground hover:bg-accent disabled:opacity-40"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <FileDrop label="Bản mới / bản đối tác gửi lại" hint="DOCX hoặc PDF (cả bản scan)" file={revised} onFile={setRevised} onClear={() => setRevised(null)} disabled={busy} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={options.ignoreCase} onChange={(event) => setOptions((o) => ({ ...o, ignoreCase: event.target.checked }))} />
            Bỏ qua chữ hoa/thường
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={options.ignorePunctuation} onChange={(event) => setOptions((o) => ({ ...o, ignorePunctuation: event.target.checked }))} />
            Bỏ qua dấu câu
          </label>
          <span className="text-xs text-muted-foreground">Luôn bỏ qua: khoảng trắng, xuống dòng, số trang, đầu/chân trang, kiểu dấu nháy.</span>
          <button
            type="button"
            onClick={runCompare}
            disabled={busy || !original || !revised}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDiff className="h-4 w-4" />}
            {busy ? "Đang so sánh…" : result ? "So sánh lại" : "So sánh"}
          </button>
        </div>
        {progress && <p className="mt-3 text-xs text-muted-foreground">{progress}</p>}
        {stale && !busy && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">File hoặc tuỳ chọn đã thay đổi — bấm “So sánh lại” để cập nhật kết quả.</p>}
        {error && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
      </section>

      {data && (
        <>
          <section className="mt-6 rounded-3xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div>
                <div className="text-2xl font-bold text-foreground">{data.changes.length} thay đổi</div>
                <div className="text-xs text-muted-foreground">
                  {data.original.name} → {data.revised.name} · {result!.elapsed.toFixed(1)} giây
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="rounded-lg bg-red-50 px-2.5 py-1 font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">{data.stats.major} quan trọng</span>
                <span className="rounded-lg bg-muted px-2.5 py-1">Thêm {data.stats.insert}</span>
                <span className="rounded-lg bg-muted px-2.5 py-1">Xoá {data.stats.delete}</span>
                <span className="rounded-lg bg-muted px-2.5 py-1">Sửa {data.stats.replace}</span>
                {data.stats.move > 0 && <span className="rounded-lg bg-muted px-2.5 py-1">Chuyển chỗ {data.stats.move}</span>}
              </div>
              {data.changes.length > 0 && (
                <div className="ml-auto flex flex-wrap gap-2 print:hidden">
                  <button type="button" onClick={exportTrackChanges} disabled={!!exporting} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
                    {exporting === "track" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDiff className="h-3.5 w-3.5" />}
                    DOCX Track Changes
                  </button>
                  <button type="button" onClick={exportReport} disabled={!!exporting} className="inline-flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent disabled:opacity-60">
                    {exporting === "report" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                    Báo cáo DOCX
                  </button>
                  <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                    <Printer className="h-3.5 w-3.5" /> In / PDF
                  </button>
                  <button type="button" onClick={copyList} className="inline-flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                    <ClipboardCopy className="h-3.5 w-3.5" /> {copied ? "Đã sao chép" : "Sao chép danh sách"}
                  </button>
                </div>
              )}
            </div>
            {[...data.original.notes.map((n) => `Bản gốc: ${n}`), ...data.revised.notes.map((n) => `Bản mới: ${n}`)].map((note) => (
              <p key={note} className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                {note}
              </p>
            ))}
          </section>

          {data.changes.length === 0 ? (
            <section className="mt-6 flex flex-col items-center rounded-3xl border bg-card p-10 text-center shadow-sm">
              <CheckCircle2 className="h-12 w-12 text-emerald-500" />
              <h2 className="mt-3 text-xl font-semibold">Hai tài liệu giống nhau về nội dung</h2>
              <p className="mt-1 text-sm text-muted-foreground">Không có chữ nào bị thêm, xoá hay sửa (đã bỏ qua khác biệt về trình bày).</p>
            </section>
          ) : (
            <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 rounded-3xl border bg-card shadow-sm">
                <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-t-3xl border-b bg-card/95 px-4 py-3 backdrop-blur print:hidden">
                  <div className="flex rounded-lg border p-0.5">
                    <button type="button" onClick={() => setView("split")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${view === "split" ? "bg-indigo-600 text-white" : "hover:bg-accent"}`}>
                      <Columns2 className="h-3.5 w-3.5" /> 2 cột
                    </button>
                    <button type="button" onClick={() => setView("unified")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${view === "unified" ? "bg-indigo-600 text-white" : "hover:bg-accent"}`}>
                      <Rows3 className="h-3.5 w-3.5" /> 1 dòng (Track Changes)
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-indigo-600" checked={onlyChanges} onChange={(event) => setOnlyChanges(event.target.checked)} />
                    Chỉ hiện đoạn có thay đổi
                  </label>
                  <div className="ml-auto flex items-center gap-1">
                    <button type="button" onClick={() => step(-1)} title="Thay đổi trước (K)" className="rounded-lg border p-1.5 hover:bg-accent">
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => step(1)} title="Thay đổi tiếp theo (J)" className="rounded-lg border p-1.5 hover:bg-accent">
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {view === "split" && (
                  <div className="hidden grid-cols-2 gap-6 border-b px-4 py-2 pl-7 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
                    <div className="truncate">Bản gốc · {data.original.name}</div>
                    <div className="truncate">Bản mới · {data.revised.name}</div>
                  </div>
                )}

                <div className="space-y-0.5 px-4 py-3 text-[15px] text-foreground">
                  {displayItems.map((item) =>
                    item.type === "gap" ? (
                      <button key={`gap-${item.key}`} type="button" onClick={() => setExpanded((current) => new Set(current).add(item.key))} className="my-1 block w-full rounded-lg border border-dashed py-1.5 text-center text-xs text-muted-foreground hover:bg-accent print:hidden">
                        … {item.count} đoạn không thay đổi (bấm để xem)
                      </button>
                    ) : (
                      <RowView
                        key={item.row.id}
                        row={item.row}
                        view={view}
                        activeId={activeId}
                        onJump={(rowId) => {
                          setExpanded(new Set(data.rows.map((r) => r.id)));
                          requestAnimationFrame(() => document.getElementById(`row-${rowId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
                        }}
                      />
                    ),
                  )}
                </div>
              </div>

              <aside className="print:hidden lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start">
                <div className="flex h-full flex-col rounded-3xl border bg-card shadow-sm">
                  <div className="border-b p-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold">Danh sách thay đổi</h2>
                      <span className="text-xs text-muted-foreground">
                        Đã duyệt {reviewedCount}/{data.changes.length}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(reviewedCount / Math.max(1, data.changes.length)) * 100}%` }} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button type="button" className={chip(severityFilter === "all")} onClick={() => setSeverityFilter("all")}>
                        Tất cả
                      </button>
                      {(["major", "normal", "minor"] as const).map((s) => (
                        <button key={s} type="button" className={chip(severityFilter === s)} onClick={() => setSeverityFilter(s)}>
                          {SEVERITY[s].label} {data.stats[s]}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button type="button" className={chip(kindFilter === "all")} onClick={() => setKindFilter("all")}>
                        Mọi loại
                      </button>
                      {(["replace", "insert", "delete", "move"] as const)
                        .filter((k) => data.stats[k] > 0)
                        .map((k) => (
                          <button key={k} type="button" className={chip(kindFilter === k)} onClick={() => setKindFilter(k)}>
                            {KIND[k]} {data.stats[k]}
                          </button>
                        ))}
                    </div>
                  </div>
                  <ul className="flex-1 space-y-2 overflow-y-auto p-3">
                    {visibleChanges.map((change) => (
                      <ChangeItem
                        key={change.id}
                        change={change}
                        index={data.changes.indexOf(change)}
                        active={change.id === activeId}
                        review={reviews[change.id]}
                        onSelect={() => select(change.id)}
                        onReview={(review) => updateReview(change.id, review)}
                      />
                    ))}
                    {visibleChanges.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">Không có thay đổi nào khớp bộ lọc.</li>}
                  </ul>
                  <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Phím tắt: J / K để chuyển tới thay đổi kế tiếp / trước đó.</p>
                </div>
              </aside>
            </section>
          )}
        </>
      )}
    </main>
  );
}
