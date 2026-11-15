"use client";
// Chọn ảnh đầu vào: kéo thả, bấm chọn, dán (Ctrl+V) hoặc lấy từ Thư viện ảnh. Kiểm tra loại file thật + giới hạn kích thước.
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Images, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/core/utils";
import { getImage, listImages, type GalleryItem } from "../lib/gallery-db";
import { ImageInputError, readImageFile } from "../lib/image-io";
import { toast, useObjectUrl } from "./ui";

export type PickedImage = { bitmap: ImageBitmap; blob: Blob; name: string; galleryId?: string; params?: GalleryItem["params"] };

export function ImageInput({ userId, maxMb, maxMp, value, onChange, initialGalleryId, label = "Ảnh gốc" }: { userId: string; maxMb: number; maxMp: number; value: PickedImage | null; onChange: (img: PickedImage | null) => void; initialGalleryId?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const preview = useObjectUrl(value?.blob);
  const limits = { maxBytes: maxMb * 1048576, maxMegapixels: maxMp };

  async function accept(blob: Blob, name: string, extra?: Pick<PickedImage, "galleryId" | "params">) {
    setError(null);
    try {
      const bitmap = await readImageFile(blob, limits);
      value?.bitmap.close();
      onChange({ bitmap, blob, name, ...extra });
    } catch (e) {
      setError(e instanceof ImageInputError ? e.message : "Không đọc được ảnh.");
    }
  }

  // mở sẵn ảnh từ thư viện (?image=<id>)
  const opened = useRef(false);
  useEffect(() => {
    if (!initialGalleryId || opened.current) return;
    opened.current = true;
    void getImage(userId, initialGalleryId).then((item) => {
      if (item) void accept(item.blob, `thu-vien-${item.id.slice(0, 8)}`, { galleryId: item.id, params: item.params });
      else toast("Không tìm thấy ảnh trong thư viện của bạn.", "error");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy một lần khi mở trang
  }, [initialGalleryId, userId]);

  // dán ảnh từ clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        void accept(file, file.name || "anh-dan");
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => setPicker(true)}>
            <Images /> Từ thư viện
          </Button>
          {value && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)} aria-label="Bỏ ảnh">
              <X />
            </Button>
          )}
        </div>
      </div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Chọn ảnh: bấm, kéo thả hoặc dán"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) void accept(f, f.name);
        }}
        className={cn("grid min-h-44 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-dashed p-2 text-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", dragging ? "border-fuchsia-500 bg-fuchsia-500/5" : "border-input hover:border-fuchsia-400 hover:bg-muted/40")}
      >
        {value && preview ? (
          <div className="space-y-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Ảnh đã chọn" className="mx-auto max-h-64 rounded object-contain" />
            <p className="text-xs text-muted-foreground">
              {value.bitmap.width} × {value.bitmap.height} px · bấm để đổi ảnh
            </p>
          </div>
        ) : (
          <div className="space-y-1.5 py-6 text-muted-foreground">
            <ImagePlus className="mx-auto size-8" />
            <p className="text-sm font-medium text-foreground">Kéo thả, bấm để chọn, hoặc dán ảnh (Ctrl+V)</p>
            <p className="text-xs">
              PNG, JPEG, WebP, GIF, BMP · tối đa {maxMb} MB, {maxMp} megapixel
            </p>
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void accept(f, f.name);
          e.target.value = "";
        }}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <GalleryPicker
        userId={userId}
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(item) => {
          setPicker(false);
          void accept(item.blob, `thu-vien-${item.id.slice(0, 8)}`, { galleryId: item.id, params: item.params });
        }}
      />
    </div>
  );
}

function GalleryPicker({ userId, open, onClose, onPick }: { userId: string; open: boolean; onClose: () => void; onPick: (item: GalleryItem) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<{ item: GalleryItem; url: string }[] | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!open) {
      if (d.open) d.close();
      return;
    }
    if (!d.open) d.showModal();
    let urls: string[] = [];
    let alive = true;
    void listImages(userId).then((list) => {
      if (!alive) return;
      const mapped = list.map((item) => ({ item, url: URL.createObjectURL(item.thumb) }));
      urls = mapped.map((m) => m.url);
      setItems(mapped);
    });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [open, userId]);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(900px,calc(100vw-2rem))] rounded-xl border bg-popover p-0 text-popover-foreground shadow-2xl backdrop:bg-black/50">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">Chọn ảnh từ thư viện</h2>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Đóng">
          <X />
        </Button>
      </div>
      <div className="max-h-[70vh] overflow-auto p-4">
        {items === null ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Thư viện trống. Ảnh bạn tạo / xử lý và bấm “Lưu vào thư viện” sẽ hiện ở đây.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {items.map(({ item, url }) => (
              <button key={item.id} type="button" onClick={() => onPick(item)} className="group overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="aspect-square w-full object-cover transition-transform group-hover:scale-105" />
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
