"use client";
// Ảnh thẻ: tách nền bằng mô hình chạy ngay trên trình duyệt (dùng lại engine của AI Image Studio), cắt theo tỉ lệ khổ ảnh,
// rồi xếp nhiều ảnh lên tờ in. Ảnh không rời khỏi máy người dùng.
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/form";
import { visionEngine, type VisionProgress } from "../ai-image-studio/engine/vision-client";
import { composeSubject, ImageInputError, readImageFile, rgbaCanvas, toRgba, type Rgba } from "../ai-image-studio/lib/image-io";
import { formatBytes } from "../ai-image-studio/lib/models";
import { BACKGROUNDS, PAPERS, PHOTO_SIZES, alphaBounds, mmToPx, portraitCrop, sheetLayout } from "./layout";

type Cut = { original: Rgba; alpha: Uint8ClampedArray; bounds: { x: number; y: number; w: number; h: number } };

function progressText(p: VisionProgress | null) {
  if (!p) return "Đang chuẩn bị…";
  if (p.stage === "download") return `Đang tải mô hình lần đầu${p.total ? ` · ${formatBytes(p.loaded)} / ${formatBytes(p.total)}` : ""} (các lần sau dùng lại, không tải nữa)`;
  if (p.stage === "load") return `Đang nạp mô hình (${p.device === "webgpu" ? "GPU" : "CPU"})…`;
  return "Đang tách nền…";
}

const blobOf = (c: HTMLCanvasElement, type: "image/png" | "image/jpeg") => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Không tạo được ảnh"))), type, 0.95));

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function IdPhoto({ host, repo, maxMb, maxMp }: { host: string; repo: string; maxMb: number; maxMp: number }) {
  const [cut, setCut] = useState<Cut | null>(null);
  const [fileName, setFileName] = useState("");
  const [sizeId, setSizeId] = useState("3x4");
  const [bgId, setBgId] = useState("blue");
  const [paperId, setPaperId] = useState("10x15");
  const [progress, setProgress] = useState<VisionProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nudge, setNudge] = useState({ zoom: 100, shift: 0 });
  const photoRef = useRef<HTMLCanvasElement>(null);
  const sheetRef = useRef<HTMLCanvasElement>(null);
  const jobId = useRef<number | null>(null);

  const size = PHOTO_SIZES.find((s) => s.id === sizeId)!;
  const bg = BACKGROUNDS.find((b) => b.id === bgId)!;
  const paper = PAPERS.find((p) => p.id === paperId)!;
  const layout = useMemo(() => sheetLayout(size, paper), [size, paper]);

  // vẽ ảnh thẻ (đúng 300 dpi) mỗi khi đổi khổ, nền hoặc chỉnh khung
  useEffect(() => {
    const canvas = photoRef.current;
    if (!canvas || !cut) return;
    const w = mmToPx(size.wMm);
    const h = mmToPx(size.hMm);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const composed = rgbaCanvas(composeSubject(cut.original, cut.alpha, { kind: "color", color: bg.color }, 1));
    const base = portraitCrop(cut.bounds, w / h);
    const z = nudge.zoom / 100;
    const cw = base.w / z;
    const ch = base.h / z;
    const crop = { x: base.x + (base.w - cw) / 2, y: base.y + (base.h - ch) / 2 + (nudge.shift / 100) * ch, w: cw, h: ch };
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    const k = w / crop.w;
    ctx.drawImage(composed, -crop.x * k, -crop.y * k, cut.original.width * k, cut.original.height * k);

    // tờ in: ảnh thẻ lặp theo lưới, có vạch cắt mờ
    const sc = sheetRef.current;
    if (!sc) return;
    const sw = mmToPx(layout.sheet.wMm);
    const sh = mmToPx(layout.sheet.hMm);
    sc.width = sw;
    sc.height = sh;
    const sctx = sc.getContext("2d");
    if (!sctx) return;
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(0, 0, sw, sh);
    for (const p of layout.places) {
      const [x, y, pw, ph] = [mmToPx(p.x), mmToPx(p.y), mmToPx(p.w), mmToPx(p.h)];
      sctx.drawImage(canvas, x, y, pw, ph);
      sctx.strokeStyle = "rgba(0,0,0,0.25)";
      sctx.lineWidth = 1;
      sctx.strokeRect(x - 0.5, y - 0.5, pw + 1, ph + 1);
    }
  }, [cut, size, bg, nudge, layout]);

  useEffect(() => () => void (jobId.current !== null && visionEngine.cancel(jobId.current)), []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setCut(null);
    setNudge({ zoom: 100, shift: 0 });
    setBusy(true);
    setFileName(file.name);
    try {
      const bitmap = await readImageFile(file, { maxBytes: maxMb * 1048576, maxMegapixels: maxMp });
      const original = toRgba(bitmap);
      bitmap.close();
      const { id, done } = visionEngine.removeBackground(host, repo, original, setProgress);
      jobId.current = id;
      const r = await done;
      if (r.type === "cancelled") return;
      if (r.type !== "mask") throw new Error("Không tách được nền.");
      const bounds = alphaBounds(r.alpha, original.width, original.height);
      if (!bounds) throw new Error("Không tìm thấy người trong ảnh. Hãy chọn ảnh chụp rõ mặt, nền không quá rối.");
      setCut({ original, alpha: r.alpha, bounds });
    } catch (e) {
      setError(e instanceof ImageInputError || e instanceof Error ? e.message : "Có lỗi khi xử lý ảnh.");
    } finally {
      jobId.current = null;
      setProgress(null);
      setBusy(false);
    }
  }

  const base = `anh-the-${size.id}`;
  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="ip-size">Khổ ảnh</Label><Select id="ip-size" value={sizeId} onChange={(e) => setSizeId(e.target.value)}>{PHOTO_SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></div>
          <div><Label htmlFor="ip-bg">Màu nền</Label><Select id="ip-bg" value={bgId} onChange={(e) => setBgId(e.target.value)}>{BACKGROUNDS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</Select></div>
          <div><Label htmlFor="ip-paper">Khổ giấy in</Label><Select id="ip-paper" value={paperId} onChange={(e) => setPaperId(e.target.value)}>{PAPERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></div>
        </div>

        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm hover:bg-muted">
          {busy ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
          <span className="font-medium">{busy ? progressText(progress) : fileName ? `Đã chọn: ${fileName}. Bấm để đổi ảnh khác` : "Chọn ảnh chân dung (chụp thẳng mặt, đủ sáng)"}</span>
          <span className="text-xs text-muted-foreground">JPG, PNG, WebP · tối đa {maxMb} MB · ảnh được xử lý ngay trên máy bạn, không tải lên đâu cả</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}</p>}
      </section>

      {cut && (
        <div className="grid gap-6 md:grid-cols-[minmax(0,320px)_1fr]">
          <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">Ảnh thẻ {size.label}</h2>
            <canvas ref={photoRef} aria-label="Ảnh thẻ đã làm" className="mx-auto max-h-96 w-auto max-w-full rounded border shadow-sm" />
            <div className="space-y-2">
              <div><Label htmlFor="ip-zoom">Thu phóng: {nudge.zoom}%</Label><input id="ip-zoom" type="range" min={70} max={140} value={nudge.zoom} onChange={(e) => setNudge({ ...nudge, zoom: Number(e.target.value) })} className="w-full" /></div>
              <div><Label htmlFor="ip-shift">Lên / xuống: {nudge.shift}</Label><input id="ip-shift" type="range" min={-20} max={20} value={nudge.shift} onChange={(e) => setNudge({ ...nudge, shift: Number(e.target.value) })} className="w-full" /></div>
            </div>
            <Button type="button" className="w-full" onClick={async () => photoRef.current && saveBlob(await blobOf(photoRef.current, "image/jpeg"), `${base}.jpg`)}><Download className="size-4" /> Tải 1 ảnh thẻ (JPG, 300 dpi)</Button>
          </section>

          <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">Tờ in {paper.label}: {layout.count} ảnh</h2>
            {layout.count === 0 ? <p className="text-sm text-muted-foreground">Khổ ảnh này lớn hơn tờ giấy, hãy chọn giấy lớn hơn.</p> : <canvas ref={sheetRef} aria-label="Tờ in ảnh thẻ" className="max-h-[28rem] w-auto max-w-full rounded border bg-white shadow-sm" />}
            <Button type="button" variant="outline" disabled={layout.count === 0} onClick={async () => sheetRef.current && saveBlob(await blobOf(sheetRef.current, "image/jpeg"), `to-in-${size.id}-${paper.id}.jpg`)}><Download className="size-4" /> Tải tờ in (JPG, 300 dpi)</Button>
            <p className="text-xs text-muted-foreground">In đúng 100% kích thước (không chọn “vừa trang”) để ảnh ra đúng {size.label}. Mang file ra tiệm in ảnh hoặc in tại nhà bằng giấy ảnh. Vạch xám mờ quanh mỗi ảnh để cắt.</p>
          </section>
        </div>
      )}
    </div>
  );
}
