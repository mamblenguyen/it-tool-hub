"use client";
// Sửa chữ trên ảnh: khoanh vùng chữ cũ → tự xoá (lấp nền theo viền) → gõ chữ mới (tiếng Việt có dấu) với font, màu, viền tuỳ chọn.
// Xử lý chính xác từng pixel trên canvas, giữ nguyên toàn bộ phần còn lại của ảnh và độ phân giải gốc. Không dùng AI vẽ lại.
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Plus, Trash2, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { addJob } from "../lib/gallery-db";
import { detectColors, fillFromBorder, fitFontSize, normalizeBox, toHex, type Box } from "../lib/text-replace";
import type { StudioProps } from "../lib/types";
import { ImageInput, type PickedImage } from "./image-input";
import { ResultActions } from "./result-actions";
import { Field, Notice, Panel, Range, StudioPage, now, toast } from "./ui";

const FONTS = [
  { value: "Be Vietnam Pro", label: "Be Vietnam Pro (thiết kế cho tiếng Việt)" },
  { value: "Montserrat", label: "Montserrat (banner, quảng cáo)" },
  { value: "Roboto", label: "Roboto" },
  { value: "Noto Sans", label: "Noto Sans" },
  { value: "Oswald", label: "Oswald (cao, hẹp)" },
  { value: "Arial", label: "Arial (có sẵn trên máy)" },
  { value: "Times New Roman", label: "Times New Roman (có sẵn)" },
] as const;
const GOOGLE_FONTS = "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,600;0,700;0,800;0,900;1,700;1,800&family=Montserrat:ital,wght@0,400;0,600;0,700;0,800;0,900;1,700;1,800&family=Roboto:wght@400;500;700;900&family=Noto+Sans:wght@400;600;700;900&family=Oswald:wght@400;500;600;700&display=swap";

type Layer = {
  id: string;
  box: Box;
  text: string;
  font: string;
  weight: number;
  italic: boolean;
  uppercase: boolean;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  shadow: boolean;
  align: "left" | "center" | "right";
  autoSize: boolean;
  size: number;
  letterSpacing: number;
  erase: "auto" | "color" | "none";
  eraseColor: string;
};
type Drag = { mode: "create" | "move" | "resize"; id: string; sx: number; sy: number; orig: Box } | null;

function fontString(l: Layer, size: number) {
  return `${l.italic ? "italic " : ""}${l.weight} ${size}px "${l.font}", "Be Vietnam Pro", Arial, sans-serif`;
}

/** Vẽ ảnh gốc + các lớp sửa chữ lên canvas (độ phân giải gốc). */
function render(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, layers: Layer[], original: boolean) {
  const { width, height } = bitmap;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0);
  if (original) return;
  for (const l of layers) {
    const b = l.box;
    if (l.erase === "auto") {
      // lấy vùng khung + viền 4 px, lấp nền theo viền rồi đặt lại (chỉ xử lý phần nhỏ, không đụng phần còn lại)
      const ring = 4;
      const rx = Math.max(0, b.x - ring);
      const ry = Math.max(0, b.y - ring);
      const rw = Math.min(width, b.x + b.w + ring) - rx;
      const rh = Math.min(height, b.y + b.h + ring) - ry;
      const region = ctx.getImageData(rx, ry, rw, rh);
      fillFromBorder(region.data, rw, rh, { x: b.x - rx, y: b.y - ry, w: b.w, h: b.h }, 3);
      ctx.putImageData(region, rx, ry);
    } else if (l.erase === "color") {
      ctx.fillStyle = l.eraseColor;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    const text = l.uppercase ? l.text.toLocaleUpperCase("vi") : l.text;
    const lines = text.split("\n");
    if (!text.trim()) continue;
    const lh = 1.15;
    ctx.save();
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${l.letterSpacing}px`;
    const measure = (s: number) => {
      ctx.font = fontString(l, s);
      return Math.max(...lines.map((t) => ctx.measureText(t).width)) + l.strokeWidth;
    };
    const size = l.autoSize ? fitFontSize(measure, b, lines.length, lh) : l.size;
    ctx.font = fontString(l, size);
    ctx.textAlign = l.align;
    ctx.textBaseline = "middle";
    const pad = b.w * 0.04;
    const x = l.align === "center" ? b.x + b.w / 2 : l.align === "left" ? b.x + pad : b.x + b.w - pad;
    const total = lines.length * size * lh;
    let y = b.y + (b.h - total) / 2 + (size * lh) / 2;
    if (l.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = size * 0.12;
      ctx.shadowOffsetY = size * 0.05;
    }
    for (const line of lines) {
      if (l.strokeWidth > 0) {
        ctx.lineJoin = "round";
        ctx.lineWidth = l.strokeWidth * 2;
        ctx.strokeStyle = l.strokeColor;
        ctx.strokeText(line, x, y);
      }
      ctx.fillStyle = l.color;
      ctx.fillText(line, x, y);
      y += size * lh;
    }
    ctx.restore();
  }
}

export function TextStudio({ userId, config, initialImageId }: StudioProps & { initialImageId?: string }) {
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; savedId: string | null } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>(null);
  const [draft, setDraft] = useState<Box | null>(null);
  const bitmap = picked?.bitmap ?? null;
  const layer = layers.find((l) => l.id === selected) ?? null;

  // font Google (có bộ chữ tiếng Việt) — miễn phí, tải một lần
  useEffect(() => {
    if (!document.querySelector(`link[data-ai-studio-fonts]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = GOOGLE_FONTS;
      link.dataset.aiStudioFonts = "1";
      document.head.append(link);
    }
    let alive = true;
    void Promise.all(FONTS.slice(0, 5).flatMap((f) => [document.fonts.load(`700 40px "${f.value}"`, "Việt"), document.fonts.load(`900 40px "${f.value}"`, "Việt")]))
      .catch(() => undefined)
      .then(() => alive && setFontsReady((n) => n + 1));
    return () => {
      alive = false;
    };
  }, []);

  // vẽ lại khi đổi lớp / font đã tải / xem ảnh gốc
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d", { willReadFrequently: true });
    if (!c || !ctx || !bitmap) return;
    render(ctx, bitmap, layers, showOriginal);
  }, [bitmap, layers, showOriginal, fontsReady]);

  const update = (id: string, patch: Partial<Layer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    setResult(null);
  };

  /** Toạ độ chuột → toạ độ điểm ảnh gốc. */
  function toImage(e: { clientX: number; clientY: number }) {
    const r = frame.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * bitmap!.width, y: ((e.clientY - r.top) / r.height) * bitmap!.height };
  }

  function createLayer(box: Box) {
    if (!bitmap) return;
    const b = normalizeBox(box, bitmap.width, bitmap.height);
    // màu chữ / nền tự đoán từ ảnh gốc trong vùng khoanh
    const off = document.createElement("canvas");
    off.width = bitmap.width;
    off.height = bitmap.height;
    const octx = off.getContext("2d", { willReadFrequently: true })!;
    octx.drawImage(bitmap, 0, 0);
    const region = octx.getImageData(b.x, b.y, b.w, b.h);
    const colors = detectColors(region.data, b.w, { x: 0, y: 0, w: b.w, h: b.h });
    const prev = layers.at(-1);
    const l: Layer = {
      id: crypto.randomUUID(),
      box: b,
      text: "",
      font: prev?.font ?? "Montserrat",
      weight: prev?.weight ?? 900,
      italic: false,
      uppercase: prev?.uppercase ?? false,
      color: toHex(colors.text),
      strokeColor: "#ffffff",
      strokeWidth: 0,
      shadow: false,
      align: "center",
      autoSize: true,
      size: Math.round(b.h * 0.7),
      letterSpacing: 0,
      erase: "auto",
      eraseColor: toHex(colors.background),
    };
    setLayers((p) => [...p, l]);
    setSelected(l.id);
    setResult(null);
    setTimeout(() => document.getElementById("txt-text")?.focus(), 50);
  }

  async function exportImage() {
    const c = canvas.current;
    if (!c || !bitmap || !layers.length) return;
    const startedAt = now();
    setShowOriginal(false);
    render(c.getContext("2d")!, bitmap, layers, false);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) return toast("Không xuất được ảnh.", "error");
    setResult({ blob, savedId: null });
    await addJob({ userId, tool: "text", status: "completed", startedAt, durationMs: now() - startedAt, summary: layers.map((l) => l.text.replace(/\n/g, " ")).filter(Boolean).join(" · ").slice(0, 140) || "(sửa chữ)", device: "canvas", outputs: 1 }).catch(() => undefined);
    toast("Đã tạo ảnh — tải về hoặc lưu vào thư viện ở bên dưới.");
  }

  const overlay = useMemo(() => (bitmap ? { w: bitmap.width, h: bitmap.height } : null), [bitmap]);
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return (
    <StudioPage title="Sửa chữ trên ảnh" description="Đổi chữ trên banner, poster, ảnh quảng cáo: khoanh vùng chữ cũ, gõ chữ mới (tiếng Việt có dấu). Chữ cũ được xoá bằng màu nền xung quanh; phần còn lại của ảnh giữ nguyên, đúng độ phân giải gốc." icon={<Type />}>
      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Panel title="Thiết lập">
          <div className="space-y-4">
            <ImageInput
              userId={userId}
              maxMb={config.maxInputMb}
              maxMp={config.maxInputMp}
              value={picked}
              onChange={(img) => {
                setPicked(img);
                setLayers([]);
                setSelected(null);
                setResult(null);
              }}
              initialGalleryId={initialImageId}
            />
            {bitmap && (
              <Notice tone="info" title="Cách dùng">
                <p>
                  1. <b>Kéo chuột</b> trên ảnh để khoanh vùng chữ cũ (khoanh sát chữ, dư một chút). 2. Gõ chữ mới. 3. Chỉnh font / màu nếu cần → <b>Tạo ảnh</b>.
                </p>
              </Notice>
            )}
            {layer && (
              <div className="space-y-3 border-t pt-4">
                <Field label="Chữ mới" htmlFor="txt-text" hint="Xuống dòng bằng Enter.">
                  <Textarea id="txt-text" rows={2} value={layer.text} onChange={(e) => update(layer.id, { text: e.target.value })} placeholder="Vd: VĨNH LONG" />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-fuchsia-600" checked={layer.uppercase} onChange={(e) => update(layer.id, { uppercase: e.target.checked })} />
                  VIẾT HOA TOÀN BỘ
                </label>
                <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
                  <Field label="Font" htmlFor="txt-font">
                    <Select id="txt-font" value={layer.font} onChange={(e) => update(layer.id, { font: e.target.value })}>
                      {FONTS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Độ đậm" htmlFor="txt-weight">
                    <Select id="txt-weight" value={layer.weight} onChange={(e) => update(layer.id, { weight: Number(e.target.value) })}>
                      {[400, 600, 700, 800, 900].map((w) => (
                        <option key={w} value={w}>
                          {w === 400 ? "Thường" : w === 600 ? "Vừa" : w === 700 ? "Đậm" : w === 800 ? "Rất đậm" : "Đậm nhất"}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Màu chữ" htmlFor="txt-color" hint="Tự lấy từ chữ cũ">
                    <div className="flex gap-1.5">
                      <input id="txt-color" type="color" value={layer.color} onChange={(e) => update(layer.id, { color: e.target.value })} className="h-9 w-12 cursor-pointer rounded border" />
                      <Input value={layer.color} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && update(layer.id, { color: e.target.value })} className="font-mono text-xs" aria-label="Mã màu chữ" />
                    </div>
                  </Field>
                  <Field label="Căn lề" htmlFor="txt-align">
                    <Select id="txt-align" value={layer.align} onChange={(e) => update(layer.id, { align: e.target.value as Layer["align"] })}>
                      <option value="left">Trái</option>
                      <option value="center">Giữa</option>
                      <option value="right">Phải</option>
                    </Select>
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-fuchsia-600" checked={layer.autoSize} onChange={(e) => update(layer.id, { autoSize: e.target.checked })} />
                  Tự co cỡ chữ vừa khung
                </label>
                {!layer.autoSize && (
                  <Field label="Cỡ chữ" htmlFor="txt-size">
                    <Range id="txt-size" value={layer.size} min={6} max={Math.max(40, Math.round(layer.box.h * 2))} step={1} onChange={(v) => update(layer.id, { size: v })} format={(v) => `${v}px`} />
                  </Field>
                )}
                <Field label="Giãn chữ" htmlFor="txt-ls">
                  <Range id="txt-ls" value={layer.letterSpacing} min={-5} max={30} step={1} onChange={(v) => update(layer.id, { letterSpacing: v })} format={(v) => `${v}px`} />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Viền chữ" htmlFor="txt-stroke">
                    <Range id="txt-stroke" value={layer.strokeWidth} min={0} max={20} step={1} onChange={(v) => update(layer.id, { strokeWidth: v })} format={(v) => (v ? `${v}px` : "Tắt")} />
                  </Field>
                  <Field label="Màu viền" htmlFor="txt-stroke-color">
                    <input id="txt-stroke-color" type="color" value={layer.strokeColor} onChange={(e) => update(layer.id, { strokeColor: e.target.value })} className="h-9 w-full cursor-pointer rounded border" disabled={!layer.strokeWidth} />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-fuchsia-600" checked={layer.italic} onChange={(e) => update(layer.id, { italic: e.target.checked })} /> Nghiêng
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-fuchsia-600" checked={layer.shadow} onChange={(e) => update(layer.id, { shadow: e.target.checked })} /> Bóng đổ
                  </label>
                </div>
                <Field label="Xoá chữ cũ" htmlFor="txt-erase" hint={layer.erase === "auto" ? "Lấp bằng màu nền quanh khung (hợp với nền trơn / chuyển màu). Nền nhiều chi tiết: chọn màu tuỳ chọn hoặc khoanh rộng hơn." : undefined}>
                  <div className="flex gap-2">
                    <Select id="txt-erase" value={layer.erase} onChange={(e) => update(layer.id, { erase: e.target.value as Layer["erase"] })}>
                      <option value="auto">Tự động (màu nền xung quanh)</option>
                      <option value="color">Phủ màu tuỳ chọn</option>
                      <option value="none">Không xoá (viết đè)</option>
                    </Select>
                    {layer.erase === "color" && <input type="color" value={layer.eraseColor} onChange={(e) => update(layer.id, { eraseColor: e.target.value })} className="h-9 w-12 shrink-0 cursor-pointer rounded border" aria-label="Màu phủ" />}
                  </div>
                </Field>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    setLayers((p) => p.filter((l) => l.id !== layer.id));
                    setSelected(null);
                    setResult(null);
                  }}
                >
                  <Trash2 /> Xoá vùng này
                </Button>
              </div>
            )}
          </div>
        </Panel>

        <div className="space-y-4">
          {bitmap && overlay ? (
            <Panel
              title={`Ảnh ${overlay.w}×${overlay.h} px · ${layers.length} vùng chữ`}
              aside={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onPointerDown={() => setShowOriginal(true)} onPointerUp={() => setShowOriginal(false)} onPointerLeave={() => setShowOriginal(false)} title="Bấm giữ để xem ảnh gốc">
                    <Eye /> Giữ để xem gốc
                  </Button>
                  <Button size="sm" onClick={() => void exportImage()} disabled={!layers.some((l) => l.text.trim())}>
                    <Plus /> Tạo ảnh
                  </Button>
                </div>
              }
            >
              <div
                ref={frame}
                className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg border"
                style={{ aspectRatio: `${overlay.w} / ${overlay.h}` }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  frame.current?.setPointerCapture(e.pointerId);
                  const p = toImage(e);
                  drag.current = { mode: "create", id: "", sx: p.x, sy: p.y, orig: { x: p.x, y: p.y, w: 0, h: 0 } };
                  setDraft({ x: p.x, y: p.y, w: 0, h: 0 });
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d || !bitmap) return;
                  const p = toImage(e);
                  const dx = p.x - d.sx;
                  const dy = p.y - d.sy;
                  if (d.mode === "create") setDraft({ x: d.sx, y: d.sy, w: dx, h: dy });
                  else if (d.mode === "move") update(d.id, { box: normalizeBox({ ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy }, bitmap.width, bitmap.height) });
                  else update(d.id, { box: normalizeBox({ ...d.orig, w: d.orig.w + dx, h: d.orig.h + dy }, bitmap.width, bitmap.height) });
                }}
                onPointerUp={() => {
                  const d = drag.current;
                  drag.current = null;
                  if (d?.mode === "create" && draft && Math.abs(draft.w) > 6 && Math.abs(draft.h) > 6) createLayer(draft);
                  setDraft(null);
                }}
              >
                <canvas ref={canvas} width={overlay.w} height={overlay.h} className="absolute inset-0 size-full" />
                {!showOriginal &&
                  layers.map((l) => (
                    <div
                      key={l.id}
                      className={cn("absolute border-2", l.id === selected ? "border-fuchsia-500 bg-fuchsia-500/5" : "border-dashed border-white/80 shadow-[0_0_0_1px_rgba(0,0,0,.4)]")}
                      style={{ left: pct(l.box.x, overlay.w), top: pct(l.box.y, overlay.h), width: pct(l.box.w, overlay.w), height: pct(l.box.h, overlay.h), cursor: "move" }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        frame.current?.setPointerCapture(e.pointerId);
                        const p = toImage(e);
                        setSelected(l.id);
                        drag.current = { mode: "move", id: l.id, sx: p.x, sy: p.y, orig: l.box };
                      }}
                    >
                      <span
                        role="presentation"
                        className="absolute -right-1.5 -bottom-1.5 size-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-fuchsia-600"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          frame.current?.setPointerCapture(e.pointerId);
                          const p = toImage(e);
                          setSelected(l.id);
                          drag.current = { mode: "resize", id: l.id, sx: p.x, sy: p.y, orig: l.box };
                        }}
                      />
                    </div>
                  ))}
                {draft && (
                  <div
                    className="pointer-events-none absolute border-2 border-dashed border-fuchsia-500 bg-fuchsia-500/10"
                    style={{ left: pct(Math.min(draft.x, draft.x + draft.w), overlay.w), top: pct(Math.min(draft.y, draft.y + draft.h), overlay.h), width: pct(Math.abs(draft.w), overlay.w), height: pct(Math.abs(draft.h), overlay.h) }}
                  />
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Kéo trên ảnh: khoanh vùng mới · Kéo khung: di chuyển · Kéo ô vuông góc dưới phải: đổi kích thước · Bấm khung: chọn để chỉnh.</p>
            </Panel>
          ) : (
            <Panel>
              <div className="grid min-h-80 place-items-center text-center text-sm text-muted-foreground">
                <p>Chọn hoặc kéo thả ảnh banner / poster cần sửa chữ.</p>
              </div>
            </Panel>
          )}
          {result && bitmap && (
            <Panel title="Ảnh đã sửa" className="space-y-3">
              <ResultActions userId={userId} tool="text" galleryLimit={config.galleryLimit} image={{ blob: result.blob, width: bitmap.width, height: bitmap.height, params: { texts: layers.map((l) => l.text).join(" | "), layers: layers.length }, name: `${picked?.name.replace(/\.[^.]+$/, "") ?? "anh"}-sua-chu` }} savedId={result.savedId} onSaved={(id) => setResult((r) => (r ? { ...r, savedId: id } : r))} />
            </Panel>
          )}
        </div>
      </div>
    </StudioPage>
  );
}
