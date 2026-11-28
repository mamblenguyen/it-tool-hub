"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Globe2, Loader2, Newspaper, RefreshCw, Settings2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import { formatDateVN, shiftDate, type NewsItemDTO, type NewsView } from "../model";
import { requestRun } from "../actions";
import { SourcesPanel } from "./sources-panel";

const timeVN = (ms: number) => (ms ? new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }) : "");
const stampVN = (ms: number) => new Date(ms).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

function Confirmation({ n }: { n: number }) {
  return n >= 2 ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 className="size-3" /> {n} báo cùng đưa tin
    </span>
  ) : (
    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300" title="Mới có một nguồn đưa tin trong danh sách của bạn. Hãy mở bài gốc để đối chiếu.">
      Chưa đối chiếu
    </span>
  );
}

function NewsCard({ item, index }: { item: NewsItemDTO; index: number }) {
  return (
    <article className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary tabular-nums">{index + 1}</span>
        <div className="min-w-0 flex-1 space-y-2">
          <h3 className="text-base font-bold leading-snug">{item.title}</h3>
          <p className="text-sm leading-relaxed text-foreground/85">{item.summary}</p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <Confirmation n={item.sourceCount} />
            {item.sources.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                title={s.title}
                className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                <span className="truncate font-medium text-foreground/80">{s.publisher}</span>
                {s.publishedAt > 0 && <span className="shrink-0 tabular-nums">· {timeVN(s.publishedAt)}</span>}
                <ExternalLink className="size-3 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

export function NewsBoard({ view }: { view: NewsView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const enabled = view.categories.filter((c) => c.enabled);
  const [tab, setTab] = useState<string>(enabled[0]?.id ?? "sources");
  const { state } = view;
  const isToday = view.date === view.today;
  const prev = shiftDate(view.date, -1);
  const next = shiftDate(view.date, 1);
  const total = enabled.reduce((n, c) => n + c.items.length, 0);

  const run = () => {
    setError("");
    startTransition(async () => {
      const r = await requestRun();
      if (!r.ok) setError(r.error.message);
      else router.refresh();
    });
  };

  const current = view.categories.find((c) => c.id === tab);
  const showSources = view.canManage && tab === "sources";
  const busy = state.running || state.runRequested;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <Newspaper className="size-5 text-amber-600 dark:text-amber-300" /> Bản tin {formatDateVN(view.date)}
          </h1>
          <p className="text-xs text-muted-foreground">
            {total > 0 ? `${total} tin nổi bật` : "Chưa có tin"}
            {state.lastRunAt > 0 && ` · cập nhật lần cuối ${stampVN(state.lastRunAt)}`} · {state.autoEnabled ? `tự cập nhật lúc ${state.scanTime} mỗi ngày` : "tự động cập nhật đang tắt"}
          </p>
        </div>
        <nav className="flex items-center gap-1" aria-label="Chọn ngày">
          <Link href={`/news?date=${prev}`} className="inline-flex size-9 items-center justify-center rounded-md border hover:bg-muted" aria-label="Ngày trước">
            <ChevronLeft className="size-4" />
          </Link>
          <Link href="/news" className={cn("inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted", isToday && "bg-muted")}>
            Hôm nay
          </Link>
          <Link
            href={`/news?date=${next}`}
            aria-disabled={view.date >= view.today}
            className={cn("inline-flex size-9 items-center justify-center rounded-md border hover:bg-muted", view.date >= view.today && "pointer-events-none opacity-40")}
            aria-label="Ngày sau"
          >
            <ChevronRight className="size-4" />
          </Link>
        </nav>
        {view.canManage && (
          <Button size="sm" onClick={run} disabled={pending || busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {state.running ? "Đang thu thập tin…" : state.runRequested ? "Đang chờ worker…" : "Cập nhật ngay"}
          </Button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {view.canManage && !state.workerOnline && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Worker trên máy chủ chưa kết nối nên bản tin chưa tự cập nhật được. Kiểm tra dịch vụ <code className="font-mono">autopilot-worker</code> trên VPS.
        </p>
      )}
      {view.canManage && state.lastError && <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">Lần chạy gần nhất gặp lỗi: {state.lastError}</p>}

      <div className="overflow-hidden rounded-xl border bg-card/50">
        <nav className="flex gap-1 overflow-x-auto border-b px-2" role="tablist" aria-label="Chuyên ngành">
          {enabled.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={tab === c.id}
              onClick={() => setTab(c.id)}
              className={cn("flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors", tab === c.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {c.name}
              <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{c.items.length}</span>
            </button>
          ))}
          {view.canManage && (
            <button
              role="tab"
              aria-selected={tab === "sources"}
              onClick={() => setTab("sources")}
              className={cn("ml-auto flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors", tab === "sources" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              <Settings2 className="size-4" /> Nguồn tin
            </button>
          )}
        </nav>

        <div className="p-4" role="tabpanel">
          {showSources ? (
            <SourcesPanel categories={view.categories} />
          ) : enabled.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Chưa có chuyên ngành nào. {view.canManage ? "Mở tab “Nguồn tin” để nạp bộ mặc định hoặc tự thêm." : "Hãy nhờ quản lý thiết lập."}</p>
          ) : !current || current.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              <Globe2 className="mx-auto mb-2 size-8 opacity-40" />
              <p>Chưa có tin {current ? `mục “${current.name}”` : ""} cho ngày {formatDateVN(view.date)}.</p>
              {isToday && state.autoEnabled && <p className="mt-1">Bản tin tự cập nhật lúc {state.scanTime} mỗi sáng.</p>}
              {isToday && !state.autoEnabled && <p className="mt-1">Tự động cập nhật đang tắt{view.canManage ? ", bấm “Cập nhật ngay” để lấy tin." : "."}</p>}
            </div>
          ) : (
            <div className="space-y-3">
              {current.items.map((it, i) => (
                <NewsCard key={it.id} item={it} index={i} />
              ))}
              <p className="pt-1 text-center text-[11px] text-muted-foreground">
                Tóm tắt do Claude viết từ nội dung các bài gốc ở trên, có thể thiếu chi tiết. Hãy mở bài gốc khi cần độ chính xác.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
