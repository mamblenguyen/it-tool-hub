"use client";
// TOOL 03 — Xoá nền bằng U²-Net (rembg) / MODNet chạy trên trình duyệt (GPU nếu có, không thì CPU). Ảnh không rời khỏi máy.
import { useEffect, useRef, useState } from "react";
import { Eraser, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { visionEngine, type VisionProgress } from "../engine/vision-client";
import { addJob } from "../lib/gallery-db";
import { composeSubject, ImageInputError, readImageFile, rgbaToBlob, toRgba, type BackgroundFill, type Rgba } from "../lib/image-io";
import { formatBytes, modelById } from "../lib/models";
import type { StudioProps } from "../lib/types";
import { ImageInput, type PickedImage } from "./image-input";
import { ResultActions } from "./result-actions";
import { BeforeAfter, Field, formatMs, Notice, Panel, ProgressBar, Range, StudioPage, toast, now } from "./ui";

type Cut = { original: Rgba; alpha: Uint8ClampedArray; ms: number; device: string; model: string };
const BG_MODELS = ["u2net", "modnet"] as const;

export function progressLabel(p: VisionProgress | null, what: string) {
  if (!p) return "Đang chuẩn bị…";
  if (p.stage === "download") return `Đang tải mô hình${p.file ? ` (${p.file})` : ""} · ${formatBytes(p.loaded)}${p.total ? ` / ${formatBytes(p.total)}` : ""}`;
  if (p.stage === "load") return `Đang nạp mô hình (${p.device === "webgpu" ? "GPU" : "CPU"})…`;
  return p.total > 1 ? `${what} · ${p.loaded}/${p.total}` : `${what}…`;
}

export function BackgroundStudio({ userId, config, initialImageId }: StudioProps & { initialImageId?: string }) {
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [modelId, setModelId] = useState<(typeof BG_MODELS)[number]>(config.bgModel);
  const [cut, setCut] = useState<Cut | null>(null);
  const [fillKind, setFillKind] = useState<"transparent" | "color" | "image">("transparent");
  const [color, setColor] = useState("#ffffff");
  const [bgImage, setBgImage] = useState<ImageBitmap | null>(null);
  const [soften, setSoften] = useState(1);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<VisionProgress | null>(null);
  const [jobId, setJobId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const bgInput = useRef<HTMLInputElement>(null);

  // ghép lại khi đổi nền / độ mềm viền
  useEffect(() => {
    if (!cut) return;
    let alive = true;
    let url: string | null = null;
    const fill: BackgroundFill = fillKind === "color" ? { kind: "color", color } : fillKind === "image" && bgImage ? { kind: "image", image: bgImage } : { kind: "transparent" };
    void rgbaToBlob(composeSubject(cut.original, cut.alpha, fill, soften), "png").then((blob) => {
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setResult({ blob, url });
      setSavedId(null);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [cut, fillKind, color, bgImage, soften]);

  useEffect(() => () => void (beforeUrl && URL.revokeObjectURL(beforeUrl)), [beforeUrl]);

  async function run() {
    if (!picked) return setError("Hãy chọn ảnh.");
    setError(null);
    const model = modelById(modelId)!;
    const original = toRgba(picked.bitmap);
    const startedAt = now();
    const { id, done } = visionEngine.removeBackground(config.host, model.repo, original, setProgress);
    setJobId(id);
    try {
      const r = await done;
      if (r.type === "cancelled") {
        toast("Đã huỷ.", "info");
        await addJob({ userId, tool: "background", status: "cancelled", startedAt, durationMs: now() - startedAt, summary: picked.name, outputs: 0 }).catch(() => undefined);
        return;
      }
      if (r.type !== "mask") return;
      setBeforeUrl(URL.createObjectURL(picked.blob));
      setCut({ original, alpha: r.alpha, ms: r.ms, device: r.device, model: model.name });
      await addJob({ userId, tool: "background", status: "completed", startedAt, durationMs: now() - startedAt, summary: `${picked.name} · ${model.name}`, device: r.device, outputs: 1 }).catch(() => undefined);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      await addJob({ userId, tool: "background", status: "failed", startedAt, durationMs: now() - startedAt, summary: picked.name, error: message, outputs: 0 }).catch(() => undefined);
    } finally {
      setJobId(null);
      setProgress(null);
    }
  }

  const running = jobId !== null;
  return (
    <StudioPage title="Xoá nền ảnh" description="Tách chủ thể khỏi nền tự động, xuất PNG trong suốt hoặc thay bằng màu / ảnh nền khác. Chạy ngay trên máy bạn — ảnh không được tải lên đâu." icon={<Eraser />}>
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
                setCut(null);
                setResult(null);
              }}
              initialGalleryId={initialImageId}
            />
            <Field label="Mô hình" htmlFor="bg-model" hint={modelById(modelId)!.description}>
              <Select id="bg-model" value={modelId} onChange={(e) => setModelId(e.target.value as (typeof BG_MODELS)[number])}>
                {BG_MODELS.map((id) => {
                  const m = modelById(id)!;
                  return (
                    <option key={id} value={id}>
                      {m.name} · {formatBytes(m.files[0].bytes)} · {m.license}
                    </option>
                  );
                })}
              </Select>
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void run()} disabled={!picked || running}>
                <Eraser /> {running ? "Đang xoá nền…" : "Xoá nền"}
              </Button>
              {running && (
                <Button variant="outline" onClick={() => jobId !== null && visionEngine.cancel(jobId)}>
                  <Square /> Huỷ
                </Button>
              )}
            </div>
            {running && <ProgressBar value={progress?.loaded ?? 0} max={progress?.total ?? 0} label={progressLabel(progress, "Đang tách chủ thể")} indeterminate={!progress || progress.stage !== "download" || !progress.total} />}

            {cut && (
              <div className="space-y-3 border-t pt-4">
                <Field label="Nền mới" htmlFor="bg-fill">
                  <div className="grid grid-cols-3 gap-1.5" id="bg-fill" role="radiogroup">
                    {(
                      [
                        ["transparent", "Trong suốt"],
                        ["color", "Màu đơn"],
                        ["image", "Ảnh khác"],
                      ] as const
                    ).map(([k, label]) => (
                      <button key={k} type="button" role="radio" aria-checked={fillKind === k} onClick={() => (k === "image" && !bgImage ? bgInput.current?.click() : setFillKind(k))} className={cn("rounded-md border px-2 py-1.5 text-sm", fillKind === k ? "border-fuchsia-500 bg-fuchsia-500/10 font-medium" : "hover:bg-muted")}>
                        {label}
                      </button>
                    ))}
                  </div>
                </Field>
                {fillKind === "color" && (
                  <div className="flex items-center gap-2">
                    <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 cursor-pointer rounded border" aria-label="Chọn màu nền" />
                    <Input value={color} onChange={(e) => /^#[0-9a-f]{0,6}$/i.test(e.target.value) && setColor(e.target.value)} className="w-28 font-mono" aria-label="Mã màu" />
                    {["#ffffff", "#000000", "#f3f4f6", "#2563eb", "#16a34a", "#f43f5e"].map((c) => (
                      <button key={c} type="button" aria-label={`Màu ${c}`} onClick={() => setColor(c)} className="size-6 rounded-full border" style={{ background: c }} />
                    ))}
                  </div>
                )}
                {fillKind === "image" && (
                  <Button size="sm" variant="outline" onClick={() => bgInput.current?.click()}>
                    Đổi ảnh nền
                  </Button>
                )}
                <input
                  ref={bgInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      setBgImage(await readImageFile(f, { maxBytes: config.maxInputMb * 1048576, maxMegapixels: config.maxInputMp }));
                      setFillKind("image");
                    } catch (err) {
                      toast(err instanceof ImageInputError ? err.message : "Không đọc được ảnh nền.", "error");
                    }
                  }}
                />
                <Field label="Làm mềm viền" htmlFor="bg-soften" hint="Tăng nếu viền chủ thể bị răng cưa / gắt.">
                  <Range id="bg-soften" value={soften} min={0} max={6} step={1} onChange={setSoften} format={(v) => `${v} px`} />
                </Field>
              </div>
            )}
          </div>
        </Panel>

        <div className="space-y-4">
          {cut && result && beforeUrl ? (
            <Panel className="space-y-3">
              <BeforeAfter before={beforeUrl} after={result.url} checker={fillKind === "transparent"} />
              <p className="text-xs text-muted-foreground">
                {cut.original.width}×{cut.original.height} px · {cut.model} · {cut.device === "webgpu" ? "GPU" : "CPU"} · {formatMs(cut.ms)}
              </p>
              <ResultActions userId={userId} tool="background" galleryLimit={config.galleryLimit} defaultFormat={fillKind === "transparent" ? "png" : "jpeg"} image={{ blob: result.blob, width: cut.original.width, height: cut.original.height, params: { model: modelId, background: fillKind, color: fillKind === "color" ? color : null }, name: `${picked?.name.replace(/\.[^.]+$/, "") ?? "anh"}-xoa-nen` }} savedId={savedId} onSaved={setSavedId} />
            </Panel>
          ) : (
            <Panel>
              <div className="grid min-h-80 place-items-center text-center text-sm text-muted-foreground">
                <p>{picked ? "Bấm “Xoá nền” để tách chủ thể. Lần đầu sẽ tải mô hình (một lần)." : "Chọn hoặc kéo thả một ảnh để bắt đầu."}</p>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </StudioPage>
  );
}
