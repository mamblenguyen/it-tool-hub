"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { commentOnDocument, transitionDocument } from "@/modules/docs/actions/documents";
import { Button } from "@/components/ui/button";
import { Badge, Textarea } from "@/components/ui/form";
import { formatDate } from "@/core/utils";

export type PanelAction = { action: string; label: string };
export type PanelEvent = { id: string; kind: string; body: string | null; version: number; createdAt: string; by: string | null };

const STEPS = [
  { key: "DRAFT", label: "Nháp" },
  { key: "IN_REVIEW", label: "Chờ duyệt" },
  { key: "APPROVED", label: "Đã duyệt" },
  { key: "PUBLISHED", label: "Xuất bản" },
] as const;

const EVENT_LABEL: Record<string, { text: string; tone: "muted" | "green" | "amber" | "blue" }> = {
  COMMENT: { text: "Nhận xét", tone: "muted" },
  SUBMITTED: { text: "Gửi duyệt", tone: "blue" },
  APPROVED: { text: "Đã duyệt", tone: "green" },
  CHANGES_REQUESTED: { text: "Yêu cầu sửa", tone: "amber" },
  PUBLISHED: { text: "Xuất bản", tone: "green" },
  STATUS_CHANGE: { text: "Trạng thái", tone: "muted" },
};

const CONFIRM: Record<string, string> = {
  publish: "Xuất bản tài liệu này cho người đọc?",
  unpublish: "Gỡ xuất bản? Tài liệu sẽ quay về Nháp.",
  archive: "Lưu trữ tài liệu? Tài liệu sẽ biến mất khỏi site.",
};

export function ReviewPanel({ documentId, status, statusLabel, actions, events, version, blockedReason }: {
  documentId: string; status: string; statusLabel: string; actions: PanelAction[]; events: PanelEvent[]; version: number; blockedReason?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  const stepIndex = status === "CHANGES_REQUESTED" ? 0 : Math.max(0, STEPS.findIndex((s) => s.key === status));
  const needsComment = (a: string) => a === "request_changes";

  function run(action: string) {
    if (CONFIRM[action] && !window.confirm(CONFIRM[action])) return;
    start(async () => {
      setError(null);
      const res = await transitionDocument(documentId, action, comment);
      if (!res.ok) return setError(res.error.fields?.comment ? `Cần nhập nội dung: ${res.error.fields.comment}` : res.error.message);
      setComment("");
      router.refresh();
    });
  }

  function send() {
    start(async () => {
      setError(null);
      const res = await commentOnDocument(documentId, comment);
      if (!res.ok) return setError(res.error.fields?._ ?? res.error.message);
      setComment("");
      router.refresh();
    });
  }

  return (
    <section className="space-y-3 rounded-lg border p-3" aria-label="Quy trình review">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Review</h2>
        <Badge tone={status === "PUBLISHED" || status === "APPROVED" ? "green" : status === "CHANGES_REQUESTED" ? "amber" : status === "IN_REVIEW" ? "blue" : "muted"}>{statusLabel} · v{version}</Badge>
      </div>

      {status !== "ARCHIVED" && (
        <ol className="flex items-center gap-1 text-[11px]" aria-label="Tiến trình">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex flex-1 items-center gap-1">
              <span className={`grid size-5 shrink-0 place-items-center rounded-full border text-[10px] ${i < stepIndex ? "border-emerald-500 bg-emerald-500 text-white" : i === stepIndex ? (status === "CHANGES_REQUESTED" ? "border-amber-500 bg-amber-500/20" : "border-primary bg-primary text-primary-foreground") : "text-muted-foreground"}`}>
                {i < stepIndex ? <Check className="size-3" /> : i + 1}
              </span>
              <span className={i === stepIndex ? "font-medium" : "text-muted-foreground"}>{s.label}</span>
            </li>
          ))}
        </ol>
      )}
      {status === "CHANGES_REQUESTED" && <p className="rounded bg-amber-500/10 p-2 text-xs">Reviewer yêu cầu chỉnh sửa. Sửa theo nhận xét bên dưới, lưu, rồi gửi duyệt lại.</p>}

      <Textarea rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Nhận xét hoặc ghi chú cho bước này…" aria-label="Nhận xét" />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {blockedReason && <p className="text-xs text-muted-foreground">{blockedReason}</p>}

      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button
            key={a.action}
            size="sm"
            variant={a.action === "approve" || a.action === "submit" || a.action === "publish" ? "default" : a.action === "archive" ? "ghost" : "outline"}
            disabled={pending || !!blockedReason || (needsComment(a.action) && !comment.trim())}
            title={needsComment(a.action) && !comment.trim() ? "Nhập lý do trước" : undefined}
            onClick={() => run(a.action)}
          >
            {pending && <Loader2 className="size-3.5 animate-spin" />} {a.label}
          </Button>
        ))}
        <Button size="sm" variant="outline" disabled={pending || !comment.trim()} onClick={send}>Chỉ gửi nhận xét</Button>
      </div>

      <ul className="max-h-80 space-y-2 overflow-y-auto border-t pt-3 text-sm">
        {events.map((e) => {
          const meta = EVENT_LABEL[e.kind] ?? EVENT_LABEL.COMMENT;
          return (
            <li key={e.id} className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Badge tone={meta.tone}>{meta.text}</Badge>
                <span className="font-medium">{e.by ?? "—"}</span>
                <span className="text-muted-foreground">v{e.version} · {formatDate(e.createdAt)}</span>
              </div>
              {/* plain text: React escapes it */}
              {e.body && <p className="whitespace-pre-wrap text-muted-foreground">{e.body}</p>}
            </li>
          );
        })}
        {events.length === 0 && <li className="text-xs text-muted-foreground">Chưa có hoạt động review.</li>}
      </ul>
    </section>
  );
}
