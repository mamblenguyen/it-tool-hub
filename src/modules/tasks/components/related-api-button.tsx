"use client";

import { useState } from "react";
import Link from "@/components/link";
import { AlertTriangle, Braces, ExternalLink } from "lucide-react";
import { cn } from "@/core/utils";
import type { ApiEndpointRef } from "../model";
import { Modal } from "./modal";

const METHOD_TONE: Record<string, string> = {
  GET: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  POST: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  PUT: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  PATCH: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  DELETE: "bg-red-500/10 text-red-700 dark:text-red-300",
};

function statusOf(api: ApiEndpointRef) {
  if (!api.available) return { label: "Không còn khả dụng", tone: "bg-slate-500/10 text-slate-600" };
  if (api.changeKind === "REMOVED") return { label: "Đã loại bỏ", tone: "bg-red-500/10 text-red-700 dark:text-red-300" };
  if (api.breaking) return { label: "Breaking change", tone: "bg-red-500/10 text-red-700 dark:text-red-300" };
  if (api.deprecated || api.changeKind === "DEPRECATED") return { label: "Deprecated", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" };
  if (api.changeKind === "NEW") return { label: "Mới", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" };
  if (api.changeKind === "UPDATED") return { label: "Đã cập nhật", tone: "bg-blue-500/10 text-blue-700 dark:text-blue-300" };
  return { label: "Đang hoạt động", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" };
}

export function RelatedApiButton({ apis, compact = false }: { apis: ApiEndpointRef[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!apis.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); setOpen(true); }}
        className={cn("inline-flex items-center justify-center gap-1.5 rounded-md border border-primary/25 bg-primary/5 font-semibold text-primary hover:bg-primary/10", compact ? "px-2 py-1 text-[11px]" : "w-full px-3 py-2 text-xs")}
      >
        <Braces className="size-3.5" /> API liên quan <span className="rounded-full bg-primary/10 px-1.5 text-[10px]">{apis.length}</span>
      </button>
      {open && (
        <Modal title="API liên quan" subtitle={`${apis.length} endpoint được gắn với công việc`} onClose={() => setOpen(false)} size="lg">
          <div className="space-y-3 p-4">
            {apis.map((api) => {
              const status = statusOf(api);
              return (
                <article key={api.id} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <span className={cn("rounded-md px-2 py-1 font-mono text-xs font-bold", METHOD_TONE[api.method] ?? "bg-muted text-foreground")}>{api.method}</span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold leading-6">{api.summary || api.path}</h3>
                      <p className="break-all font-mono text-sm text-muted-foreground">{api.path}</p>
                    </div>
                    <span className={cn("rounded-full px-2 py-1 text-[11px] font-semibold", status.tone)}>{status.label}</span>
                  </div>
                  {(api.space || api.group || api.version) && <p className="mt-3 text-xs text-muted-foreground">{[api.space, api.group, api.version && `v${api.version.replace(/^v/i, "")}`].filter(Boolean).join(" · ")}</p>}
                  <div className="mt-3 flex justify-end">
                    {api.available ? (
                      <Link href={api.href} onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
                        Xem tài liệu API <ExternalLink className="size-3.5" />
                      </Link>
                    ) : <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><AlertTriangle className="size-3.5" /> Endpoint đã bị xóa khỏi Docs</span>}
                  </div>
                </article>
              );
            })}
          </div>
        </Modal>
      )}
    </>
  );
}
