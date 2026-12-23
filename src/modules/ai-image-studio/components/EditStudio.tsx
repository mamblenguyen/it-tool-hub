"use client";
// TOOL 02 — Sửa ảnh theo mô tả và TOOL 05 — Biến thể ảnh, với ảnh gốc làm tham chiếu. Chọn giữa FLUX.2 (Cloudflare, miễn phí)
// và Gemini (trả phí, key riêng của người dùng).
// Tuỳ chọn tô vùng: kết quả chỉ được ghép vào vùng đã tô, phần còn lại giữ nguyên ảnh gốc.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/link";
import { Brush, ImagePlus, Layers, Square, Type, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { generateCloud, referenceImage } from "../engine/cloud-client";
import { CLOUD_MODELS, cloudModel, editOutputSize, imagesPerDay, PROVIDER_LABEL, type CloudModelId } from "../lib/cloud-models";
import { addJob } from "../lib/gallery-db";
import { blendByMask, featherMask, rgbaToBlob, toRgba, type Rgba } from "../lib/image-io";
import { looksLikeTextEdit } from "../lib/prompt-language";
import { BUILDER, joinParts } from "../lib/prompts";
import type { CloudUserProps, StudioProps } from "../lib/types";
import { CloudStatus } from "./cloud-status";
import { GeminiGate } from "./gemini-gate";
import { ImageInput, type PickedImage } from "./image-input";
import { MaskPainter } from "./mask-painter";
import { ResultActions } from "./result-actions";
import { BeforeAfter, Field, formatMs, Notice, now, Panel, ProgressBar, StudioPage, toast } from "./ui";

type Mode = "edit" | "variations";
/** ref: ảnh tham chiếu 512 px (FLUX.2) · refHi: 1024 px (Gemini) */
type Work = { rgba: Rgba; url: string; width: number; height: number; ref: Blob; refHi: Blob };
type Out = { key: string; blob: Blob; url: string; seed: number; ms: number; params: Record<string, string | number | boolean | null>; savedId?: string | null };

const MAX_SEED = 2_147_483_647;
const VARIATION_PROMPT = "Create a new variation of this image. Keep the same main subject, identity and overall composition; vary details naturally.";
const CHANGES = [
  { key: "style", label: "Đổi phong cách", options: BUILDER.style },
  { key: "lighting", label: "Đổi ánh sáng", options: BUILDER.lighting },
  { key: "color", label: "Đổi màu sắc", options: BUILDER.color },
  { key: "environment", label: "Đổi bối cảnh / nền", options: BUILDER.environment },
] as const;

export function EditStudio({ userId, config, mode, initialImageId, quota: initialQuota, isAdmin, hasGeminiKey }: StudioProps & CloudUserProps & { mode: Mode; initialImageId?: string }) {
  const isEdit = mode === "edit";
  const editModels = CLOUD_MODELS.filter((x) => x.edit && (x.provider === "cloudflare" || config.gemini.enabled));
  const [hasKey, setHasKey] = useState(hasGeminiKey);
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [extras, setExtras] = useState<{ blob: Blob; hi: Blob; url: string }[]>([]);
  const [prompt, setPrompt] = useState("");
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [model, setModel] = useState<CloudModelId>(cloudModel(config.cloud.defaultModel)?.edit ? config.cloud.defaultModel : "flux-2-klein-4b");
  const [count, setCount] = useState(isEdit ? 1 : 3);
  const [useMask, setUseMask] = useState(false);
  const [mask, setMask] = useState<Uint8ClampedArray | null>(null);
  const [outs, setOuts] = useState<Out[]>([]);
  const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState(initialQuota);
  const abort = useRef<AbortController | null>(null);
  const extraInput = useRef<HTMLInputElement>(null);

  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const track = (u: string) => (urls.current.push(u), u);
  const left = quota ? Math.max(0, quota.limit - quota.used) : Infinity;
  const m = cloudModel(model)!;

  async function onPick(img: PickedImage | null) {
    setPicked(img);
    setOuts([]);
    setMask(null);
    if (!img) return setWork(null);
    const size = editOutputSize(img.bitmap.width, img.bitmap.height);
    const rgba = toRgba(img.bitmap, size.width, size.height);
    const url = track(URL.createObjectURL(await rgbaToBlob(rgba, "png")));
    setWork({ rgba, url, width: size.width, height: size.height, ref: await referenceImage(img.bitmap, 512), refHi: await referenceImage(img.bitmap, 1024) });
    if (!isEdit && typeof img.params?.userPrompt === "string" && !prompt) setPrompt(img.params.userPrompt);
  }

  const onMask = useCallback((v: Uint8ClampedArray | null) => setMask(v), []);

  async function run() {
    if (!work) return setError("Hãy chọn ảnh gốc.");
    const changeText = Object.values(changes).filter(Boolean);
    if (isEdit && prompt.trim().length < 2 && !changeText.length) return setError("Hãy mô tả thay đổi mong muốn hoặc chọn ít nhất một kiểu thay đổi.");
    if (isEdit && useMask && !mask) return setError("Hãy tô lên vùng cần sửa (hoặc tắt “Chỉ áp dụng vào vùng đã tô”).");
    const paid = cloudModel(model)!.provider === "gemini";
    const hiRes = cloudModel(model)!.refSize > 512;
    // Gemini (trả phí) không tính vào hạn mức ảnh miễn phí của Hub
    const n = paid ? count : Math.min(count, left);
    if (n <= 0) return setError("Bạn đã dùng hết hạn mức ảnh miễn phí hôm nay. Chờ 7 giờ sáng hoặc dùng Gemini (trả phí).");
    setError(null);
    const base = isEdit ? prompt.trim() : prompt.trim() ? `${VARIATION_PROMPT} ${prompt.trim()}` : VARIATION_PROMPT;
    const finalPrompt = joinParts([base, ...changeText.map((c) => `change to ${c}`)]);
    const soft = isEdit && useMask && mask ? featherMask(mask, work.width, work.height, 6) : null;
    const controller = new AbortController();
    abort.current = controller;
    const images = hiRes ? [work.refHi, ...extras.map((x) => x.hi)] : [work.ref, ...extras.map((x) => x.blob)];
    setRunning({ done: 0, total: n });
    setOuts([]);
    const startedAt = now();
    let made = 0;
    try {
      for (let i = 0; i < n; i++) {
        const seed = Math.floor(Math.random() * MAX_SEED);
        const r = await generateCloud({ prompt: finalPrompt, model, width: work.width, height: work.height, seed, images, signal: controller.signal });
        if (r.quota) setQuota(r.quota);
        let blob = r.blob;
        // ảnh trả về có thể khác kích thước một chút → đưa về đúng kích thước làm việc; có mask thì chỉ ghép vùng đã tô
        const bitmap = await createImageBitmap(r.blob);
        if (soft || bitmap.width !== work.width || bitmap.height !== work.height) {
          const out = toRgba(bitmap, work.width, work.height);
          blob = await rgbaToBlob(soft ? blendByMask(work.rgba, out, soft) : out, "png");
        }
        bitmap.close();
        made++;
        setOuts((prev) => [...prev, { key: `${startedAt}-${i}`, blob, url: track(URL.createObjectURL(blob)), seed: r.seed, ms: r.ms, params: { userPrompt: prompt.trim(), prompt: finalPrompt, model, width: work.width, height: work.height, seed: r.seed, masked: !!soft } }]);
        setRunning({ done: i + 1, total: n });
      }
      await addJob({ userId, tool: mode, status: "completed", startedAt, durationMs: now() - startedAt, summary: (prompt || finalPrompt).slice(0, 140), device: paid ? "gemini" : "cloudflare", outputs: made }).catch(() => undefined);
    } catch (e) {
      const cancelled = e instanceof DOMException && e.name === "AbortError";
      const message = cancelled ? "Đã huỷ." : e instanceof Error ? e.message : String(e);
      if (!cancelled) setError(message);
      else toast("Đã huỷ.", "info");
      await addJob({ userId, tool: mode, status: cancelled ? "cancelled" : "failed", startedAt, durationMs: now() - startedAt, summary: (prompt || finalPrompt).slice(0, 140), error: cancelled ? undefined : message, device: paid ? "gemini" : "cloudflare", outputs: made }).catch(() => undefined);
    } finally {
      setRunning(null);
      abort.current = null;
    }
  }

  const isGemini = m.provider === "gemini";
  const disabled = !!running || !work || (isGemini ? !config.gemini.enabled || !hasKey : !config.cloud.configured || left <= 0);
  return (
    <StudioPage
      title={isEdit ? "Sửa ảnh bằng AI" : "Tạo biến thể ảnh"}
      description={isEdit ? "Tải ảnh lên và mô tả thay đổi: đổi trang phục, màu, nền, thêm / bớt vật thể, đổi chữ… AI dùng ảnh gốc làm tham chiếu và giữ những phần bạn không nhắc tới. Chọn FLUX.2 (miễn phí) hoặc Gemini (trả phí, chính xác hơn)." : "Tạo nhiều phiên bản khác nhau từ một ảnh, giữ chủ thể và bố cục; có thể đổi phong cách, ánh sáng, màu sắc hoặc bối cảnh."}
      icon={isEdit ? <Brush /> : <Layers />}
    >
      <CloudStatus config={config} quota={quota} isAdmin={isAdmin} />
      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel title="Thiết lập">
          <div className="space-y-4">
            <ImageInput userId={userId} maxMb={config.maxInputMb} maxMp={config.maxInputMp} value={picked} onChange={(img) => void onPick(img)} initialGalleryId={initialImageId} />
            <Field label={isEdit ? "Mô tả thay đổi" : "Ghi chú thêm (không bắt buộc)"} htmlFor="edit-prompt" hint={isEdit ? "Viết như ra lệnh: “Change the jacket to red leather”, “Replace the text \"TRÀ VINH\" with \"VĨNH LONG\"”. Nói rõ cái gì giữ nguyên." : "Vd: in winter with snow · as a watercolor painting"}>
              <Textarea id="edit-prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1500} />
            </Field>
            {isEdit && looksLikeTextEdit(prompt) && (
              <Notice tone="info" title="Mẹo sửa chữ">
                <p>Ghi chữ cũ và chữ mới trong dấu ngoặc kép, viết đúng hoa / thường, vd: Replace the text &quot;TRÀ VINH&quot; with &quot;VĨNH LONG&quot;, keep the same font, color and everything else.</p>
                <p>
                  Cần chính xác tuyệt đối từng pixel (đúng font, không đụng phần khác)? Dùng{" "}
                  <Link href={`/ai-image-studio/text${picked?.galleryId ? `?image=${picked.galleryId}` : ""}`} className="inline-flex items-center gap-1 font-medium">
                    <Type className="size-3.5" /> Sửa chữ trên ảnh
                  </Link>
                  .
                </p>
              </Notice>
            )}
            <div className="grid grid-cols-2 gap-3">
              {CHANGES.map((c) => (
                <Field key={c.key} label={c.label} htmlFor={`chg-${c.key}`}>
                  <Select id={`chg-${c.key}`} value={changes[c.key] ?? ""} onChange={(e) => setChanges((prev) => ({ ...prev, [c.key]: e.target.value }))}>
                    {c.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <Field label="Ảnh tham chiếu thêm (không bắt buộc)" htmlFor="edit-extra" hint={`Tối đa ${m.maxRefs - 1} ảnh: logo, khuôn mặt, sản phẩm, phong cách… để AI bám theo. Nhắc tới chúng trong mô tả (“the logo from the second image”).`}>
              <div className="flex flex-wrap items-center gap-2">
                {extras.map((x, i) => (
                  <div key={x.url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.url} alt={`Tham chiếu ${i + 2}`} className="size-14 rounded border object-cover" />
                    <button type="button" aria-label="Bỏ ảnh tham chiếu" className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-destructive text-white" onClick={() => setExtras((p) => p.filter((y) => y !== x))}>
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
                {extras.length < m.maxRefs - 1 && (
                  <Button id="edit-extra" type="button" size="sm" variant="outline" onClick={() => extraInput.current?.click()}>
                    <ImagePlus /> Thêm ảnh
                  </Button>
                )}
                <input
                  ref={extraInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      const [blob, hi] = await Promise.all([referenceImage(f, 512), referenceImage(f, 1024)]);
                      setExtras((p) => [...p, { blob, hi, url: track(URL.createObjectURL(blob)) }]);
                    } catch {
                      toast("Không đọc được ảnh tham chiếu.", "error");
                    }
                  }}
                />
              </div>
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
              <Field label="Mô hình AI" htmlFor="edit-model" hint={isGemini ? "Trả phí — dùng key của bạn" : `≈ ${work ? imagesPerDay(model, work.width, work.height, 1 + extras.length) : imagesPerDay(model, 1024, 1024, 1)} ảnh/ngày cho cả Hub`}>
                <Select id="edit-model" value={model} onChange={(e) => setModel(e.target.value as CloudModelId)}>
                  {(["cloudflare", "gemini"] as const).map((p) =>
                    editModels.some((x) => x.provider === p) ? (
                      <optgroup key={p} label={PROVIDER_LABEL[p]}>
                        {editModels
                          .filter((x) => x.provider === p)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </optgroup>
                    ) : null,
                  )}
                </Select>
              </Field>
              <Field label={isEdit ? "Số kết quả" : "Số biến thể"} htmlFor="edit-count">
                <Select id="edit-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {isGemini && <GeminiGate enabled={config.gemini.enabled} hasKey={hasKey} onChange={setHasKey} />}
            {isEdit && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={useMask} onChange={(e) => setUseMask(e.target.checked)} className="size-4 accent-fuchsia-600" />
                Chỉ áp dụng vào vùng đã tô (phần còn lại giữ nguyên)
              </label>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => void run()} disabled={disabled}>
                {isEdit ? <Brush /> : <Layers />} {running ? "Đang xử lý…" : isEdit ? "Sửa ảnh" : "Tạo biến thể"}
              </Button>
              {running && (
                <Button variant="outline" onClick={() => abort.current?.abort()}>
                  <Square /> Huỷ
                </Button>
              )}
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          {running && <ProgressBar value={running.done} max={running.total} label={`Đang xử lý ${Math.min(running.done + 1, running.total)}/${running.total} bằng ${m.name}…`} indeterminate={running.total === 1} />}
          {isEdit && useMask && work && (
            <Panel title="Tô vùng cần sửa">
              <MaskPainter imageUrl={work.url} width={work.width} height={work.height} onChange={onMask} />
            </Panel>
          )}
          {outs.length === 0 && !(isEdit && useMask && work) && (
            <Panel>
              <div className="grid min-h-80 place-items-center text-center text-sm text-muted-foreground">
                <p>{work ? "Bấm nút bên trái để bắt đầu. Kết quả và so sánh trước / sau hiện ở đây." : "Chọn hoặc kéo thả một ảnh để bắt đầu."}</p>
              </div>
            </Panel>
          )}
          {work && outs.length > 0 && (
            <div className={isEdit && outs.length === 1 ? "space-y-4" : "grid gap-4 xl:grid-cols-2"}>
              {outs.map((o) => (
                <Panel key={o.key} className="space-y-3">
                  {isEdit ? (
                    <BeforeAfter before={work.url} after={o.url} />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.url} alt={`Biến thể seed ${o.seed}`} className="w-full rounded-lg border" />
                  )}
                  <p className="text-xs text-muted-foreground">
                    {cloudModel(String(o.params.model))?.name} · seed <span className="font-mono">{o.seed}</span> · {work.width}×{work.height} · {formatMs(o.ms)}
                  </p>
                  <ResultActions userId={userId} tool={mode} galleryLimit={config.galleryLimit} image={{ blob: o.blob, width: work.width, height: work.height, params: o.params, name: `${isEdit ? "sua-anh" : "bien-the"}-${o.seed}` }} savedId={o.savedId} onSaved={(sid) => setOuts((prev) => prev.map((x) => (x.key === o.key ? { ...x, savedId: sid } : x)))} />
                </Panel>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Ảnh gốc được thu nhỏ để làm tham chiếu (512 px với FLUX.2, 1024 px với Gemini); ảnh kết quả cạnh dài 1024 px. Cần lớn hơn: dùng công cụ Phóng to.</p>
        </div>
      </div>
    </StudioPage>
  );
}
