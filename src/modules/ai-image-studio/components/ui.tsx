"use client";
// Thành phần giao diện dùng chung của AI Image Studio (theo phong cách Tailwind / component của Hub).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/core/utils";

export function StudioPage({ title, description, icon, actions, children }: { title: string; description: string; icon?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {icon && <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300 [&_svg]:size-6">{icon}</div>}
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
            <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
      <Toaster />
    </div>
  );
}

export function Panel({ title, children, className, aside }: { title?: string; children: React.ReactNode; className?: string; aside?: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 shadow-xs", className)}>
      {(title || aside) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: React.ReactNode; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Range({ id, value, min, max, step, onChange, format, disabled }: { id: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <input id={id} type="range" className="h-2 w-full cursor-pointer accent-fuchsia-600 disabled:cursor-not-allowed" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-14 shrink-0 text-right font-mono text-sm tabular-nums">{format ? format(value) : value}</span>
    </div>
  );
}

export function ProgressBar({ value, max, label, indeterminate }: { value: number; max: number; label?: string; indeterminate?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : pct} aria-label={label}>
      {label && (
        <div className="flex justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{label}</span>
          {!indeterminate && <span className="tabular-nums">{pct}%</span>}
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full bg-fuchsia-600 transition-[width] duration-300", indeterminate && "w-1/3 animate-pulse")} style={indeterminate ? undefined : { width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "ok"; title?: string; children: React.ReactNode }) {
  const styles = {
    info: "border-blue-500/30 bg-blue-500/5 text-blue-900 dark:text-blue-200",
    warn: "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    error: "border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200",
    ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
  }[tone];
  const Icon = tone === "error" || tone === "warn" ? AlertTriangle : tone === "ok" ? CheckCircle2 : Info;
  return (
    <div className={cn("flex gap-2.5 rounded-lg border p-3 text-sm", styles)} role={tone === "error" ? "alert" : undefined}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
        {title && <p className="font-medium">{title}</p>}
        <div className="max-h-48 overflow-auto [&_a]:underline">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin", className)} />;
}

// ---------- Toast ----------

type ToastItem = { id: number; text: string; tone: "ok" | "error" | "info" };
let toasts: ToastItem[] = [];
let toastId = 1;
const toastListeners = new Set<() => void>();
const emitToasts = () => toastListeners.forEach((l) => l());

export function toast(text: string, tone: ToastItem["tone"] = "ok") {
  const id = toastId++;
  toasts = [...toasts, { id, text, tone }].slice(-4);
  emitToasts();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emitToasts();
  }, tone === "error" ? 7000 : 3500);
}

const EMPTY: ToastItem[] = [];
function Toaster() {
  const items = useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toasts,
    () => EMPTY,
  );
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cn("pointer-events-auto flex items-start gap-2 rounded-lg border bg-popover px-3 py-2.5 text-sm shadow-lg", t.tone === "error" && "border-red-500/40", t.tone === "ok" && "border-emerald-500/40")}>
          {t.tone === "error" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-500" /> : t.tone === "ok" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" /> : <Info className="mt-0.5 size-4 shrink-0 text-blue-500" />}
          <span className="min-w-0 flex-1">{t.text}</span>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            aria-label="Đóng"
            onClick={() => {
              toasts = toasts.filter((x) => x.id !== t.id);
              emitToasts();
            }}
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------- Hộp thoại xác nhận ----------

export function ConfirmDialog({ open, title, children, confirmLabel, destructive, onConfirm, onClose }: { open: boolean; title: string; children: React.ReactNode; confirmLabel: string; destructive?: boolean; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(480px,calc(100vw-2rem))] rounded-xl border bg-popover p-0 text-popover-foreground shadow-2xl backdrop:bg-black/50">
      <div className="space-y-3 p-5">
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="space-y-2 text-sm text-muted-foreground">{children}</div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={() => {
              onConfirm();
              onClose();
            }}
            autoFocus
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

// ---------- So sánh trước / sau ----------

export function BeforeAfter({ before, after, checker }: { before: string; after: string; checker?: boolean }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="space-y-2">
      <div className={cn("relative overflow-hidden rounded-lg border", checker ? "bg-[conic-gradient(#e5e7eb_25%,#fff_0_50%,#e5e7eb_0_75%,#fff_0)] bg-[length:20px_20px] dark:bg-[conic-gradient(#27272a_25%,#18181b_0_50%,#27272a_0_75%,#18181b_0)]" : "bg-muted")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh blob: URL do người dùng tạo, không qua tối ưu ảnh của Next */}
        <img src={after} alt="Sau khi xử lý" className="block h-auto max-h-[70vh] w-full object-contain" />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={before} alt="Ảnh gốc" className="block h-full max-h-[70vh] w-full object-contain" />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.3)]" style={{ left: `${pos}%` }} />
        <span className="absolute top-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">Trước</span>
        <span className="absolute top-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">Sau</span>
      </div>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="w-full accent-fuchsia-600" aria-label="Kéo để so sánh trước và sau" />
    </div>
  );
}

/** URL tạm cho Blob, tự thu hồi khi đổi / huỷ. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ với tài nguyên ngoài (object URL), thu hồi khi dọn dẹp
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [blob]);
  return blob ? url : null;
}

/** Thời điểm hiện tại (ms). Hàm ở cấp module để dùng trong trình xử lý sự kiện. */
export const now = () => Date.now();

export function formatMs(ms: number) {
  return ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} giây` : `${Math.floor(ms / 60_000)} phút ${Math.round((ms % 60_000) / 1000)} giây`;
}
