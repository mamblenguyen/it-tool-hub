"use client";

import { useState, useTransition } from "react";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Globe2, Loader2, Newspaper, RefreshCw, Settings2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import { NEWS_RUN_TIME, formatDateVN, shiftDate, type NewsItemDTO, type NewsView } from "../model";
import { runNow } from "../actions";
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
          {item.summary && <p className="text-sm leading-relaxed text-foreground/85">{item.summary}</p>}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <Confirmation n={item.sourceCount} />
            {item.sources[0]?.lang && item.sources[0].lang !== "vi" && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">Bài {item.sources[0].lang === "ja" ? "tiếng Nhật" : "tiếng Anh"}</span>}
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
  const [notice, setNotice] = useState("");
  const enabled = view.categories.filter((c) => c.enabled);
  const [tab, setTab] = useState<string>(enabled[0]?.id ?? "sources");
  const { state } = view;
  const isToday = view.date === view.today;
  const prev = shiftDate(view.date, -1);
  const next = shiftDate(view.date, 1);
  const total = enabled.reduce((n, c) => n + c.items.length, 0);

  const run = () => {
    setError("");
    setNotice("");
    startTransition(async () => {
      const r = await runNow();
      if (!r.ok) return setError(r.error.message);
      setNotice(r.data.failures.length ? `Đã cập nhật ${r.data.saved} tin. Chưa lấy được: ${r.data.failures.join(" · ")}` : `Đã cập nhật ${r.data.saved} tin.`);
      router.refresh();
    });
  };

  const current = view.categories.find((c) => c.id === tab);
  const showSources = view.canManage && tab === "sources";
  const busy = pending || state.running;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <Newspaper className="size-5 text-amber-600 dark:text-amber-300" /> Bản tin {formatDateVN(view.date)}
          </h1>
          <p className="text-xs text-muted-foreground">
            {total > 0 ? `${total} tin nổi bật` : "Chưa có tin"}
            {state.lastRunAt > 0 && ` · cập nhật lần cuối ${stampVN(state.lastRunAt)}`} · {state.autoEnabled ? `tự cập nhật khoảng ${NEWS_RUN_TIME} mỗi ngày` : "tự động cập nhật đang tắt"}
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
          <Button size="sm" onClick={run} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {busy ? "Đang thu thập tin…" : "Cập nhật ngay"}
          </Button>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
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
              {isToday && state.autoEnabled && <p className="mt-1">Bản tin tự cập nhật khoảng {NEWS_RUN_TIME} mỗi sáng.</p>}
              {isToday && !state.autoEnabled && <p className="mt-1">Tự động cập nhật đang tắt{view.canManage ? ", bấm “Cập nhật ngay” để lấy tin." : "."}</p>}
            </div>
          ) : (
            <div className="space-y-3">
              {current.items.map((it, i) => (
                <NewsCard key={it.id} item={it} index={i} />
              ))}
              <p className="pt-1 text-center text-[11px] text-muted-foreground">
                Tin được chọn tự động theo số báo cùng đưa tin; nội dung là tiêu đề và mô tả do chính báo viết, bài tiếng Anh chưa được dịch.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
