"use client";
// TOOL 04 — Phóng to ảnh ×2 / ×4 bằng Swin2SR (Apache-2.0) trên trình duyệt, xử lý theo từng mảnh để không tràn bộ nhớ.
import { useEffect, useState } from "react";
import { Square, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { visionEngine, type VisionProgress } from "../engine/vision-client";
import { addJob } from "../lib/gallery-db";
import { alphaOf, resizeRgba, rgbaToBlob, toRgba, unsharp, type Rgba } from "../lib/image-io";
import { modelById } from "../lib/models";
import type { StudioProps } from "../lib/types";
import { progressLabel } from "./BackgroundStudio";
import { ImageInput, type PickedImage } from "./image-input";
import { ResultActions } from "./result-actions";
import { BeforeAfter, Field, formatMs, Notice, Panel, ProgressBar, Range, StudioPage, toast, now } from "./ui";

const MODES = [
  { value: "x2", label: "Phóng to ×2 — giữ nét (ảnh sạch, ảnh AI)", model: "swin2sr-x2", scale: 2, factor: 2 },
  { value: "x4", label: "Phóng to ×4 — khử nhiễu (ảnh chụp đời thực)", model: "swin2sr-x4", scale: 4, factor: 4 },
  { value: "x2-denoise", label: "Phóng to ×2 — khử nhiễu mạnh", model: "swin2sr-x4", scale: 4, factor: 2 },
] as const;
type ModeValue = (typeof MODES)[number]["value"];

export function UpscaleStudio({ userId, config, initialImageId }: StudioProps & { initialImageId?: string }) {
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [mode, setMode] = useState<ModeValue>("x2");
  const [sharpen, setSharpen] = useState(0);
  const [tile, setTile] = useState(160);
  const [out, setOut] = useState<{ blob: Blob; url: string; width: number; height: number; ms: number; device: string } | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<VisionProgress | null>(null);
  const [jobId, setJobId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => () => void (out && URL.revokeObjectURL(out.url)), [out]);
  useEffect(() => () => void (beforeUrl && URL.revokeObjectURL(beforeUrl)), [beforeUrl]);

  const m = MODES.find((x) => x.value === mode)!;
  const outW = picked ? picked.bitmap.width * m.factor : 0;
  const outH = picked ? picked.bitmap.height * m.factor : 0;
  // ảnh kết quả ≤ giới hạn; ảnh trung gian (×4 của chế độ khử nhiễu ×2) ≤ 2 lần giới hạn
  const tooBig = picked ? Math.max(outW, outH) > config.maxOutputSide || Math.max(picked.bitmap.width, picked.bitmap.height) * m.scale > config.maxOutputSide * 2 : false;

  async function run() {
    if (!picked) return setError("Hãy chọn ảnh.");
    if (tooBig) return setError(`Ảnh kết quả ${outW}×${outH} vượt giới hạn ${config.maxOutputSide} px. Dùng ảnh nhỏ hơn hoặc chế độ ×2.`);
    setError(null);
    const model = modelById(m.model)!;
    const src = toRgba(picked.bitmap);
    const startedAt = now();
    const { id, done } = visionEngine.upscale(config.host, model.repo, m.scale, src, tile, setProgress);
    setJobId(id);
    try {
      const r = await done;
      if (r.type === "cancelled") {
        toast("Đã huỷ.", "info");
        await addJob({ userId, tool: "upscale", status: "cancelled", startedAt, durationMs: now() - startedAt, summary: picked.name, outputs: 0 }).catch(() => undefined);
        return;
      }
      if (r.type !== "upscaled") return;
      let img: Rgba = r.image;
      if (m.factor !== m.scale) img = resizeRgba(img, outW, outH); // ×4 khử nhiễu rồi thu về ×2
      // giữ kênh trong suốt của ảnh gốc (mô hình chỉ xử lý RGB)
      const alpha = alphaOf(src);
      if (alpha.some((a) => a < 255)) {
        const big = resizeRgba({ data: src.data, width: src.width, height: src.height }, img.width, img.height);
        const data = new Uint8ClampedArray(img.data);
        for (let i = 0; i < img.width * img.height; i++) data[i * 4 + 3] = big.data[i * 4 + 3];
        img = { ...img, data };
      }
      img = unsharp(img, sharpen);
      const blob = await rgbaToBlob(img, "png");
      setBeforeUrl(URL.createObjectURL(picked.blob));
      setOut({ blob, url: URL.createObjectURL(blob), width: img.width, height: img.height, ms: r.ms, device: r.device });
      setSavedId(null);
      await addJob({ userId, tool: "upscale", status: "completed", startedAt, durationMs: now() - startedAt, summary: `${picked.name} · ${m.label.split(" —")[0]} → ${img.width}×${img.height}`, device: r.device, outputs: 1 }).catch(() => undefined);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      await addJob({ userId, tool: "upscale", status: "failed", startedAt, durationMs: now() - startedAt, summary: picked.name, error: message, outputs: 0 }).catch(() => undefined);
    } finally {
      setJobId(null);
      setProgress(null);
    }
  }

  const running = jobId !== null;
  return (
    <StudioPage title="Phóng to ảnh" description="Tăng độ phân giải ×2 hoặc ×4, làm nét và khử nhiễu bằng AI. Ảnh lớn được xử lý theo từng mảnh để không tràn bộ nhớ." icon={<ZoomIn />}>
      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel title="Thiết lập">
          <div className="space-y-4">
            <ImageInput
              userId={userId}
              maxMb={config.maxInputMb}
              maxMp={config.maxInputMp}
              value={picked}
              onChange={(img) => {
                setPicked(img);
                setOut(null);
              }}
              initialGalleryId={initialImageId}
            />
            <Field label="Chế độ" htmlFor="up-mode" hint={`${modelById(m.model)!.name} · ${modelById(m.model)!.license}`}>
              <Select id="up-mode" value={mode} onChange={(e) => setMode(e.target.value as ModeValue)}>
                {MODES.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </Select>
            </Field>
            {picked && (
              <p className={tooBig ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                {picked.bitmap.width}×{picked.bitmap.height} → <b>{outW}×{outH}</b> px {tooBig && `(vượt giới hạn ${config.maxOutputSide} px)`}
              </p>
            )}
            <Field label="Làm nét thêm" htmlFor="up-sharpen" hint="Áp dụng sau khi phóng to (unsharp mask).">
              <Range id="up-sharpen" value={sharpen} min={0} max={1.5} step={0.1} onChange={setSharpen} format={(v) => (v === 0 ? "Tắt" : v.toFixed(1))} />
            </Field>
            <Field label="Kích thước mảnh" htmlFor="up-tile" hint="Mảnh nhỏ: tốn ít bộ nhớ hơn nhưng chậm hơn. Giảm nếu bị lỗi bộ nhớ.">
              <Select id="up-tile" value={tile} onChange={(e) => setTile(Number(e.target.value))}>
                {[96, 128, 160, 192, 256].map((t) => (
                  <option key={t} value={t}>
                    {t} px
                  </option>
                ))}
              </Select>
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void run()} disabled={!picked || running || tooBig}>
                <ZoomIn /> {running ? "Đang phóng to…" : "Phóng to"}
              </Button>
              {running && (
                <Button variant="outline" onClick={() => jobId !== null && visionEngine.cancel(jobId)}>
                  <Square /> Huỷ
                </Button>
              )}
            </div>
            {running && <ProgressBar value={progress?.loaded ?? 0} max={progress?.total ?? 0} label={progressLabel(progress, "Đang xử lý mảnh")} indeterminate={!progress || progress.stage === "load" || !progress.total} />}
          </div>
        </Panel>
        <div className="space-y-4">
          {out && beforeUrl ? (
            <Panel className="space-y-3">
              <BeforeAfter before={beforeUrl} after={out.url} />
              <p className="text-xs text-muted-foreground">
                {out.width}×{out.height} px · {out.device === "webgpu" ? "GPU" : "CPU"} · {formatMs(out.ms)}
              </p>
              <ResultActions userId={userId} tool="upscale" galleryLimit={config.galleryLimit} image={{ blob: out.blob, width: out.width, height: out.height, params: { mode, sharpen }, name: `${picked?.name.replace(/\.[^.]+$/, "") ?? "anh"}-${mode}` }} savedId={savedId} onSaved={setSavedId} />
            </Panel>
          ) : (
            <Panel>
              <div className="grid min-h-80 place-items-center text-center text-sm text-muted-foreground">
                <p>{picked ? "Bấm “Phóng to”. Lần đầu sẽ tải mô hình (~54 MB, một lần)." : "Chọn hoặc kéo thả một ảnh để bắt đầu."}</p>
              </div>
            </Panel>
          )}
          <p className="text-xs text-muted-foreground">Trên máy không có card đồ hoạ, phóng to chạy bằng CPU và có thể mất vài phút với ảnh lớn.</p>
        </div>
      </div>
    </StudioPage>
  );
}
