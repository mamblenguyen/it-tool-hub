"use client";
// Thư viện ảnh: lưu trên trình duyệt (IndexedDB) theo tài khoản. Tìm kiếm, lọc, xem chi tiết, tải, xoá, tạo lại từ cấu hình.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/link";
import { Images, RefreshCw, Star, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { deleteImages, listImages, TOOL_LABEL, updateImage, type GalleryItem, type StudioTool } from "../lib/gallery-db";
import { formatBytes } from "../lib/models";
import { ResultActions } from "./result-actions";
import { ConfirmDialog, Panel, StudioPage, toast, useObjectUrl } from "./ui";

type Row = { item: GalleryItem; thumb: string };
const RANGES = [
  { value: "all", label: "Mọi lúc", ms: Infinity },
  { value: "1d", label: "24 giờ qua", ms: 86_400_000 },
  { value: "7d", label: "7 ngày qua", ms: 7 * 86_400_000 },
  { value: "30d", label: "30 ngày qua", ms: 30 * 86_400_000 },
];

export function GalleryStudio({ userId, galleryLimit }: { userId: string; galleryLimit: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [tool, setTool] = useState<"" | StudioTool>("");
  const [model, setModel] = useState("");
  const [range, setRange] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<GalleryItem | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [now] = useState(() => Date.now());
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let alive = true;
    let urls: string[] = [];
    listImages(userId)
      .then((list) => {
        if (!alive) return;
        const mapped = list.map((item) => ({ item, thumb: URL.createObjectURL(item.thumb) }));
        urls = mapped.map((m) => m.thumb);
        setRows(mapped);
      })
      .catch((e) => {
        if (!alive) return;
        setRows([]);
        toast(`Không đọc được thư viện: ${e instanceof Error ? e.message : e}`, "error");
      });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [userId, version]);

  const models = useMemo(() => [...new Set((rows ?? []).map((r) => r.item.params.model).filter((m): m is string => typeof m === "string"))], [rows]);
  const maxAge = RANGES.find((r) => r.value === range)!.ms;
  const shown = (rows ?? []).filter(({ item }) => {
    if (tool && item.tool !== tool) return false;
    if (model && item.params.model !== model) return false;
    if (favOnly && !item.favorite) return false;
    if (now - item.createdAt > maxAge) return false;
    if (q) {
      const text = `${item.params.userPrompt ?? ""} ${item.params.prompt ?? ""} ${TOOL_LABEL[item.tool]}`.toLowerCase();
      if (!text.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const totalBytes = (rows ?? []).reduce((s, r) => s + r.item.blob.size + r.item.thumb.size, 0);

  async function remove(ids: string[]) {
    const n = await deleteImages(userId, ids);
    setSelected(new Set());
    if (detail && ids.includes(detail.id)) setDetail(null);
    reload();
    toast(`Đã xoá ${n} ảnh.`);
  }

  async function toggleFav(item: GalleryItem) {
    await updateImage(userId, item.id, { favorite: !item.favorite });
    if (detail?.id === item.id) setDetail({ ...item, favorite: !item.favorite });
    reload();
  }

  return (
    <StudioPage
      title="Thư viện ảnh"
      description={`Ảnh bạn đã lưu, nằm trong trình duyệt trên máy này (không tải lên máy chủ). ${rows ? `${rows.length}/${galleryLimit} ảnh · ${formatBytes(totalBytes)}.` : ""}`}
      icon={<Images />}
      actions={
        selected.size > 0 && (
          <Button variant="destructive" size="sm" onClick={() => setConfirm([...selected])}>
            <Trash2 /> Xoá {selected.size} ảnh đã chọn
          </Button>
        )
      }
    >
      <Panel>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_170px_200px_150px_auto]">
          <Input aria-label="Tìm theo prompt" placeholder="Tìm theo prompt…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Lọc theo công cụ" value={tool} onChange={(e) => setTool(e.target.value as StudioTool | "")}>
            <option value="">Mọi công cụ</option>
            {(Object.keys(TOOL_LABEL) as StudioTool[]).map((t) => (
              <option key={t} value={t}>
                {TOOL_LABEL[t]}
              </option>
            ))}
          </Select>
          <Select aria-label="Lọc theo mô hình" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Mọi mô hình</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
          <Select aria-label="Lọc theo thời gian" value={range} onChange={(e) => setRange(e.target.value)}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
          <Button variant={favOnly ? "default" : "outline"} onClick={() => setFavOnly((v) => !v)} aria-pressed={favOnly}>
            <Star /> Yêu thích
          </Button>
        </div>
      </Panel>

      {rows === null ? (
        <p className="text-sm text-muted-foreground">Đang tải thư viện…</p>
      ) : shown.length === 0 ? (
        <Panel>
          <div className="grid min-h-60 place-items-center text-center text-sm text-muted-foreground">
            <div className="space-y-2">
              <Images className="mx-auto size-10 opacity-40" />
              <p>{rows.length ? "Không có ảnh khớp bộ lọc." : "Thư viện trống."}</p>
              {!rows.length && (
                <p>
                  Tạo ảnh ở{" "}
                  <Link className="underline" href="/ai-image-studio/generate">
                    Tạo ảnh
                  </Link>{" "}
                  rồi bấm “Lưu vào thư viện”.
                </p>
              )}
            </div>
          </div>
        </Panel>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {shown.map(({ item, thumb }) => {
            const isSel = selected.has(item.id);
            return (
              <div key={item.id} className={cn("group relative overflow-hidden rounded-lg border bg-muted", isSel && "ring-2 ring-fuchsia-500")}>
                <button type="button" className="block w-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => setDetail(item)} aria-label={`Xem ảnh ${TOOL_LABEL[item.tool]}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" className="aspect-square w-full object-cover" />
                </button>
                <label className="absolute top-1.5 left-1.5 grid size-6 cursor-pointer place-items-center rounded bg-black/50">
                  <input
                    type="checkbox"
                    className="size-4 accent-fuchsia-600"
                    aria-label="Chọn ảnh"
                    checked={isSel}
                    onChange={() =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                  />
                </label>
                {item.favorite && <Star className="absolute top-1.5 right-1.5 size-5 fill-amber-400 text-amber-400 drop-shadow" />}
                <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-xs">
                  <Badge tone="purple">{TOOL_LABEL[item.tool]}</Badge>
                  <span className="text-muted-foreground">{new Date(item.createdAt).toLocaleDateString("vi-VN")}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {detail && <Detail userId={userId} item={detail} galleryLimit={galleryLimit} onClose={() => setDetail(null)} onDelete={() => setConfirm([detail.id])} onFav={() => void toggleFav(detail)} />}
      <ConfirmDialog open={!!confirm} title={`Xoá ${confirm?.length ?? 0} ảnh?`} confirmLabel="Xoá vĩnh viễn" destructive onConfirm={() => confirm && void remove(confirm)} onClose={() => setConfirm(null)}>
        <p>Ảnh bị xoá khỏi thư viện trên trình duyệt này và không khôi phục được.</p>
      </ConfirmDialog>
    </StudioPage>
  );
}

function Detail({ userId, item, galleryLimit, onClose, onDelete, onFav }: { userId: string; item: GalleryItem; galleryLimit: number; onClose: () => void; onDelete: () => void; onFav: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const url = useObjectUrl(item.blob);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const p = item.params;
  const shownParams = Object.entries(p).filter(([k, v]) => v !== null && v !== "" && k !== "userPrompt");
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(1100px,calc(100vw-2rem))] rounded-xl border bg-popover p-0 text-popover-foreground shadow-2xl backdrop:bg-black/60">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">
          {TOOL_LABEL[item.tool]} · {item.width}×{item.height} · {new Date(item.createdAt).toLocaleString("vi-VN")}
        </h2>
        <Button size="icon" variant="ghost" onClick={() => ref.current?.close()} aria-label="Đóng">
          <X />
        </Button>
      </div>
      <div className="grid max-h-[80vh] gap-4 overflow-auto p-4 md:grid-cols-[minmax(0,1fr)_340px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" className="max-h-[70vh] w-full rounded-lg border object-contain" />}
        <div className="space-y-3 text-sm">
          {typeof p.userPrompt === "string" && p.userPrompt && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">Mô tả gốc</p>
              <p className="break-words">{p.userPrompt}</p>
            </div>
          )}
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
            {shownParams.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-words font-mono">{String(v)}</dd>
              </div>
            ))}
          </dl>
          <ResultActions userId={userId} tool={item.tool} galleryLimit={galleryLimit} image={{ blob: item.blob, width: item.width, height: item.height, params: item.params, name: `${item.tool}-${item.id.slice(0, 8)}` }} savedId={item.id} />
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {item.tool === "generate" && (
              <Button size="sm" asChild>
                <Link href={`/ai-image-studio/generate?remix=${item.id}`}>
                  <RefreshCw /> Tạo lại từ cấu hình này
                </Link>
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={onFav}>
              <Star className={item.favorite ? "fill-amber-400 text-amber-400" : undefined} /> {item.favorite ? "Bỏ yêu thích" : "Yêu thích"}
            </Button>
            <Button size="sm" variant="destructive" onClick={onDelete}>
              <Trash2 /> Xoá
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
