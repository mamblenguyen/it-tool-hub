"use client";
// Thao tác với một ảnh kết quả: tải về (PNG / JPEG / WebP), lưu vào thư viện, mở sang công cụ khác.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { addImage, GalleryFullError, type GalleryItem, type StudioTool } from "../lib/gallery-db";
import { convertBlob, downloadBlob, EXPORT_FORMATS, safeFileName, thumbnailOf, type ExportFormat } from "../lib/image-io";
import { toast } from "./ui";

export type ResultImage = { blob: Blob; width: number; height: number; params: GalleryItem["params"]; name: string };

const SEND_TO: readonly { tool: string; label: string }[] = [
  { tool: "edit", label: "Sửa ảnh" },
  { tool: "variations", label: "Biến thể" },
  { tool: "background", label: "Xoá nền" },
  { tool: "upscale", label: "Phóng to" },
  { tool: "text", label: "Sửa chữ trên ảnh" },
];

export function ResultActions({ userId, tool, image, galleryLimit, defaultFormat = "png", savedId, onSaved }: { userId: string; tool: StudioTool; image: ResultImage; galleryLimit: number; defaultFormat?: ExportFormat; savedId?: string | null; onSaved?: (id: string) => void }) {
  const router = useRouter();
  const [format, setFormat] = useState<ExportFormat>(defaultFormat);
  const [busy, setBusy] = useState(false);

  async function save(): Promise<string | null> {
    if (savedId) return savedId;
    setBusy(true);
    try {
      const item = await addImage({ userId, tool, blob: image.blob, thumb: await thumbnailOf(image.blob), width: image.width, height: image.height, params: image.params }, galleryLimit);
      onSaved?.(item.id);
      toast("Đã lưu vào thư viện ảnh.");
      return item.id;
    } catch (e) {
      toast(e instanceof GalleryFullError ? e.message : `Không lưu được: ${e instanceof Error ? e.message : e}`, "error");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    try {
      const fmt = EXPORT_FORMATS.find((f) => f.value === format)!;
      downloadBlob(await convertBlob(image.blob, format), safeFileName(image.name, fmt.ext));
    } catch (e) {
      toast(`Không xuất được ảnh: ${e instanceof Error ? e.message : e}`, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5">
        <Select aria-label="Định dạng tải về" value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} className="h-8 w-auto py-0 text-xs">
          {EXPORT_FORMATS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.value.toUpperCase()}
            </option>
          ))}
        </Select>
        <Button size="sm" onClick={() => void download()} disabled={busy}>
          <Download /> Tải về
        </Button>
      </div>
      <Button size="sm" variant="outline" onClick={() => void save()} disabled={busy || !!savedId}>
        {savedId ? <Check /> : <BookmarkPlus />} {savedId ? "Đã lưu" : "Lưu vào thư viện"}
      </Button>
      <Select
        aria-label="Mở ảnh này trong công cụ khác"
        className="h-8 w-auto py-0 text-xs"
        value=""
        disabled={busy}
        onChange={async (e) => {
          const target = e.target.value;
          if (!target) return;
          const id = await save();
          if (id) router.push(`/ai-image-studio/${target}?image=${id}`);
        }}
      >
        <option value="">Mở trong…</option>
        {SEND_TO.filter((s) => s.tool !== tool).map((s) => (
          <option key={s.tool} value={s.tool}>
            {s.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
