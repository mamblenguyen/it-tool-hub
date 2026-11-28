"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Download, Plus, Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/core/errors";
import { LANG_LABEL, REGION_LABEL, type CategoryDTO, type FeedDTO, type Lang, type Region } from "../model";
import { addCategory, addFeed, deleteCategory, deleteFeed, loadDefaults, setCategoryEnabled, setFeedEnabled } from "../actions";

const inputCls = "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function Health({ f }: { f: FeedDTO }) {
  if (f.lastOk === null) return <span className="text-[11px] text-muted-foreground">Chưa đọc lần nào</span>;
  return f.lastOk ? (
    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 className="size-3" /> {f.lastCount} bài
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[11px] text-destructive" title={f.lastError}>
      <CircleAlert className="size-3" /> Lỗi: {f.lastError || "không đọc được"}
    </span>
  );
}

function AddFeed({ categoryId, act }: { categoryId: string; act: (fn: () => Promise<ActionResult<undefined>>, after?: () => void) => void }) {
  const [open, setOpen] = useState(false);
  const [publisher, setPublisher] = useState("");
  const [url, setUrl] = useState("");
  const [region, setRegion] = useState<Region>("vn");
  const [lang, setLang] = useState<Lang>("vi");
  if (!open)
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Thêm nguồn RSS
      </Button>
    );
  return (
    <form
      className="grid gap-2 rounded-lg border bg-background/60 p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () => addFeed({ categoryId, publisher, url, region, lang }),
          () => {
            setOpen(false);
            setPublisher("");
            setUrl("");
          },
        );
      }}
    >
      <input className={inputCls} placeholder="Tên báo (vd. VnExpress)" value={publisher} onChange={(e) => setPublisher(e.target.value)} required maxLength={60} autoFocus />
      <input className={inputCls} placeholder="Địa chỉ RSS (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={500} type="url" />
      <select className={inputCls} value={region} onChange={(e) => setRegion(e.target.value as Region)} aria-label="Phạm vi">
        {(Object.keys(REGION_LABEL) as Region[]).map((r) => (
          <option key={r} value={r}>{REGION_LABEL[r]}</option>
        ))}
      </select>
      <select className={inputCls} value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label="Ngôn ngữ gốc">
        {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
          <option key={l} value={l}>{LANG_LABEL[l]}</option>
        ))}
      </select>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm">Thêm nguồn</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Hủy</Button>
      </div>
    </form>
  );
}

export function SourcesPanel({ categories }: { categories: CategoryDTO[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [name, setName] = useState("");

  const act = (fn: () => Promise<ActionResult<undefined>>, after?: () => void) => {
    setError("");
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        after?.();
        router.refresh();
      } else setError(r.error.fields ? Object.values(r.error.fields)[0] : r.error.message);
    });
  };

  return (
    <div className={cn("space-y-4", pending && "opacity-70")}>
      <p className="text-sm text-muted-foreground">
        Bản tin chỉ đọc những nguồn RSS có trong danh sách này, nên mọi tin đều đến từ báo bạn đã chọn. Sau khi thêm hoặc bớt, bấm “Cập nhật ngay” để thấy kết quả.
      </p>
      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {categories.length === 0 && (
        <div className="rounded-lg border border-dashed p-6 text-center">
          <p className="mb-3 text-sm text-muted-foreground">Chưa có chuyên ngành nào. Nạp bộ mặc định gồm 5 chuyên ngành và các báo VnExpress, Tuổi Trẻ, Thanh Niên, Dân trí, VietnamNet, VTV, Báo Chính phủ, CafeF, BBC, The Verge, TechCrunch, Reuters.</p>
          <Button onClick={() => act(() => loadDefaults())}>
            <Download className="size-4" /> Nạp bộ mặc định
          </Button>
        </div>
      )}

      {categories.map((c) => (
        <section key={c.id} className="rounded-xl border bg-background/50">
          <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
            <h3 className="flex-1 text-sm font-bold">
              {c.name} <span className="font-normal text-muted-foreground">· {c.feeds.filter((f) => f.enabled).length}/{c.feeds.length} nguồn bật</span>
            </h3>
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={c.enabled} onChange={(e) => act(() => setCategoryEnabled(c.id, e.target.checked))} /> Hiển thị
            </label>
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => confirm(`Xóa chuyên ngành “${c.name}” cùng các nguồn và tin đã lưu?`) && act(() => deleteCategory(c.id))}>
              <Trash2 className="size-4" /> Xóa
            </Button>
          </header>
          <ul className="divide-y">
            {c.feeds.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <input type="checkbox" checked={f.enabled} onChange={(e) => act(() => setFeedEnabled(f.id, e.target.checked))} aria-label={`Bật nguồn ${f.publisher}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {f.publisher} <span className="text-xs font-normal text-muted-foreground">· {REGION_LABEL[f.region]} · {LANG_LABEL[f.lang]}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground" title={f.url}>{f.url}</p>
                </div>
                <Health f={f} />
                <button type="button" className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={`Xóa nguồn ${f.publisher}`} onClick={() => act(() => deleteFeed(f.id))}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="border-t p-3">
            <AddFeed categoryId={c.id} act={act} />
          </div>
        </section>
      ))}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addCategory({ name }), () => setName(""));
        }}
      >
        <input className={cn(inputCls, "min-w-56 flex-1")} placeholder="Thêm chuyên ngành mới (vd. Y tế, Giáo dục)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        <Button type="submit" variant="outline">
          <Plus className="size-4" /> Thêm chuyên ngành
        </Button>
      </form>
    </div>
  );
}
