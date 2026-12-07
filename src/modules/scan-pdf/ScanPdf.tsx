"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Camera, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { jpegsToPdf, type JpegPage } from "./pdf";

type Mode = "color" | "gray" | "bw";
type Item = { id: string; url: string; file: File; rotate: number };
const MAX_SIDE = 2000;

async function render(item: Item, mode: Mode): Promise<JpegPage> {
  const bitmap = await createImageBitmap(item.file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const turned = item.rotate % 180 !== 0;
  const canvas = document.createElement("canvas");
  canvas.width = turned ? h : w;
  canvas.height = turned ? w : h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((item.rotate * Math.PI) / 180);
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();
  if (mode !== "color") {
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      let v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // "Tài liệu": kéo giãn tương phản để nền trắng hẳn, chữ đậm
      if (mode === "bw") v = Math.max(0, Math.min(255, (v - 100) * 2));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(image, 0, 0);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("encode failed");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

export function ScanPdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<Mode>("bw");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const add = (files: FileList | null) => {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    setItems((list) => [...list, ...images.map((file) => ({ id: crypto.randomUUID(), url: URL.createObjectURL(file), file, rotate: 0 }))].slice(0, 40));
  };
  const move = (i: number, by: number) =>
    setItems((list) => {
      const next = [...list];
      const [item] = next.splice(i, 1);
      next.splice(i + by, 0, item);
      return next;
    });

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const pages: JpegPage[] = [];
      for (const item of items) pages.push(await render(item, mode));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([jpegsToPdf(pages) as BlobPart], { type: "application/pdf" }));
      a.download = `ho-so-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch {
      setError("Không đọc được một ảnh. Hãy dùng ảnh JPG hoặc PNG.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-card p-8 text-center hover:bg-muted">
        <Camera className="size-8 text-muted-foreground" />
        <span className="font-medium">Chụp hoặc chọn ảnh giấy tờ</span>
        <span className="text-xs text-muted-foreground">Tối đa 40 trang. Ảnh được xử lý ngay trên máy bạn, không gửi lên máy chủ.</span>
        <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </label>

      {items.length > 0 && (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {items.map((item, i) => (
              <li key={item.id} className="rounded-lg border bg-card p-2">
                <div className="grid aspect-[3/4] place-items-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh xem trước từ máy người dùng */}
                  <img src={item.url} alt={`Trang ${i + 1}`} className="max-h-full max-w-full" style={{ transform: `rotate(${item.rotate}deg)`, filter: mode === "color" ? undefined : `grayscale(1)${mode === "bw" ? " contrast(1.8)" : ""}` }} />
                </div>
                <div className="mt-2 flex justify-between text-muted-foreground">
                  <button type="button" aria-label="Lên trước" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30"><ArrowUp className="size-4" /></button>
                  <button type="button" aria-label="Xuống sau" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30"><ArrowDown className="size-4" /></button>
                  <button type="button" aria-label="Xoay" onClick={() => setItems((l) => l.map((x) => (x.id === item.id ? { ...x, rotate: (x.rotate + 90) % 360 } : x)))}><RotateCw className="size-4" /></button>
                  <button type="button" aria-label="Xóa trang" onClick={() => { URL.revokeObjectURL(item.url); setItems((l) => l.filter((x) => x.id !== item.id)); }}><Trash2 className="size-4" /></button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className="h-9 rounded-md border bg-card px-3 text-sm" aria-label="Kiểu màu">
              <option value="bw">Tài liệu (chữ rõ)</option>
              <option value="gray">Đen trắng</option>
              <option value="color">Giữ màu</option>
            </select>
            <Button type="button" onClick={download} disabled={busy}>{busy ? "Đang tạo..." : `Tải PDF (${items.length} trang)`}</Button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
