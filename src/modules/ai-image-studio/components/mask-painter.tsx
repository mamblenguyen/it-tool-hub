"use client";
// Tô vùng cần sửa trên ảnh (mask). Mask có kích thước đúng bằng ảnh đưa vào mô hình (width × height).
import { useEffect, useRef, useState } from "react";
import { Brush, Eraser, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/core/utils";

export function MaskPainter({ imageUrl, width, height, onChange }: { imageUrl: string; width: number; height: number; onChange: (mask: Uint8ClampedArray | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [brush, setBrush] = useState(40);
  const [erase, setErase] = useState(false);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    onChange(null);
  }, [width, height, imageUrl, onChange]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * height };
  }

  function stroke(p: { x: number; y: number }) {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.strokeStyle = ctx.fillStyle = "rgba(217,70,239,0.55)";
    ctx.lineWidth = brush;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    const from = last.current ?? p;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  }

  function commit() {
    const c = canvas.current;
    const ctx = c?.getContext("2d", { willReadFrequently: true });
    if (!c || !ctx) return;
    const data = ctx.getImageData(0, 0, width, height).data;
    const mask = new Uint8ClampedArray(width * height);
    let any = false;
    for (let i = 0; i < mask.length; i++) {
      mask[i] = data[i * 4 + 3] > 10 ? 255 : 0;
      any ||= mask[i] > 0;
    }
    onChange(any ? mask : null);
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border bg-muted" style={{ aspectRatio: `${width} / ${height}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="Ảnh cần sửa" className="absolute inset-0 size-full object-cover" />
        <canvas
          ref={canvas}
          width={width}
          height={height}
          className={cn("absolute inset-0 size-full touch-none", erase ? "cursor-cell" : "cursor-crosshair")}
          aria-label="Tô lên vùng cần sửa"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            last.current = null;
            stroke(point(e));
          }}
          onPointerMove={(e) => drawing.current && stroke(point(e))}
          onPointerUp={() => {
            drawing.current = false;
            last.current = null;
            commit();
          }}
          onPointerCancel={() => {
            drawing.current = false;
            commit();
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button type="button" size="sm" variant={erase ? "outline" : "default"} onClick={() => setErase(false)}>
          <Brush /> Tô
        </Button>
        <Button type="button" size="sm" variant={erase ? "default" : "outline"} onClick={() => setErase(true)}>
          <Eraser /> Xoá nét
        </Button>
        <label className="flex items-center gap-2">
          Cỡ bút
          <input type="range" min={8} max={160} value={brush} onChange={(e) => setBrush(Number(e.target.value))} className="w-28 accent-fuchsia-600" />
        </label>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            const c = canvas.current;
            c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
            onChange(null);
          }}
        >
          <Trash2 /> Xoá mask
        </Button>
      </div>
    </div>
  );
}
