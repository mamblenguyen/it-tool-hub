"use client";
// TOOL 01 — Tạo ảnh từ mô tả. Chọn giữa FLUX (Cloudflare Workers AI, miễn phí, token của Hub) và Gemini (trả phí, key riêng của
// người dùng). Mọi lời gọi đi qua API của Hub; token / key nằm ở server.
import { useEffect, useRef, useState } from "react";
import { Dices, ImagePlus, RefreshCw, Sparkles, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { CloudError, generateCloud, referenceImage, type CloudResult } from "../engine/cloud-client";
import { CLOUD_MODELS, CLOUD_SIZES, cloudModel, imagesPerDay, PROVIDER_LABEL, type CloudModelId } from "../lib/cloud-models";
import { addJob, getImage } from "../lib/gallery-db";
import { applyPreset, STYLE_PRESETS } from "../lib/prompts";
import type { CloudUserProps, StudioProps } from "../lib/types";
import { CloudStatus } from "./cloud-status";
import { GeminiGate } from "./gemini-gate";
import { ResultActions } from "./result-actions";
import { Field, formatMs, Notice, now, Panel, ProgressBar, StudioPage, toast } from "./ui";

const MAX_SEED = 2_147_483_647;
const randomSeed = () => Math.floor(Math.random() * MAX_SEED);
export type GenResult = { key: string; blob: Blob; url: string; seed: number; width: number; height: number; ms: number; params: Record<string, string | number | boolean | null>; savedId?: string | null };

export function GenerateStudio({ userId, config, quota: initialQuota, isAdmin, hasGeminiKey, remixId, initialPrompt }: StudioProps & CloudUserProps & { remixId?: string; initialPrompt?: string }) {
  const sizeOf = (w: number, h: number) => CLOUD_SIZES.find((s) => s.width === w && s.height === h)?.value ?? "1024x1024";
  const [prompt, setPrompt] = useState(initialPrompt ?? "");
  const [preset, setPreset] = useState("none");
  const [model, setModel] = useState<CloudModelId>(config.cloud.defaultModel);
  const [size, setSize] = useState(sizeOf(config.defaultWidth, config.defaultHeight));
  const [seedText, setSeedText] = useState("");
  const [count, setCount] = useState(1);
  const [results, setResults] = useState<GenResult[]>([]);
  const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState(initialQuota);
  const abort = useRef<AbortController | null>(null);
  /** ảnh tham chiếu: bản 512 px (FLUX.2) và bản 1024 px (Gemini) */
  const [refs, setRefs] = useState<{ blob: Blob; hi: Blob; url: string }[]>([]);
  const [hasKey, setHasKey] = useState(hasGeminiKey);
  const refInput = useRef<HTMLInputElement>(null);

  // "Tạo lại từ cấu hình cũ" (Thư viện)
  useEffect(() => {
    if (!remixId) return;
    void getImage(userId, remixId).then((item) => {
      if (!item) return;
      const p = item.params;
      if (typeof p.userPrompt === "string") setPrompt(p.userPrompt);
      if (typeof p.preset === "string") setPreset(p.preset);
      if (typeof p.width === "number" && typeof p.height === "number") setSize(CLOUD_SIZES.find((s) => s.width === p.width && s.height === p.height)?.value ?? "1024x1024");
      if (typeof p.model === "string" && cloudModel(p.model)) setModel(p.model as CloudModelId);
      if (typeof p.seed === "number") setSeedText(String(p.seed));
      toast("Đã nạp cấu hình của ảnh trong thư viện.", "info");
    });
  }, [remixId, userId]);

  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const m = cloudModel(model)!;
  const dims = m.sizes ? (CLOUD_SIZES.find((s) => s.value === size) ?? CLOUD_SIZES[0]) : { width: 1024, height: 1024 };
  const left = quota ? Math.max(0, quota.limit - quota.used) : Infinity;

  async function run(seedOverride?: number, modelOverride?: CloudModelId) {
    // có ảnh tham chiếu → cần mô hình FLUX.2 (FLUX.1 schnell không nhận ảnh)
    let current: CloudModelId = modelOverride ?? (refs.length && !cloudModel(model)!.edit ? "flux-2-klein-4b" : model);
    const sizeFor = (id: CloudModelId) => (cloudModel(id)!.sizes ? dims : { width: 1024, height: 1024 });
    const refsFor = (id: CloudModelId) => (cloudModel(id)!.edit ? refs.map((x) => (cloudModel(id)!.refSize > 512 ? x.hi : x.blob)) : []);
    const paid = cloudModel(current)!.provider === "gemini";
    if (prompt.trim().length < 2) return setError("Hãy nhập mô tả ảnh muốn tạo.");
    setError(null);
    const final = applyPreset(prompt.trim(), "", preset).prompt;
    const firstSeed = seedOverride ?? (/^\d{1,10}$/.test(seedText) && Number(seedText) <= MAX_SEED ? Number(seedText) : randomSeed());
    // Gemini (trả phí) không tính vào hạn mức ảnh miễn phí của Hub
    const n = seedOverride !== undefined ? 1 : paid ? count : Math.min(count, left);
    if (n <= 0) return setError("Bạn đã dùng hết hạn mức ảnh miễn phí hôm nay. Chờ 7 giờ sáng hoặc dùng Gemini (trả phí).");
    const controller = new AbortController();
    abort.current = controller;
    setRunning({ done: 0, total: n });
    const startedAt = now();
    let made = 0;
    try {
      for (let i = 0; i < n; i++) {
        const seed = (firstSeed + i) % MAX_SEED;
        const attempt = (id: CloudModelId) => {
          const d = sizeFor(id);
          return generateCloud({ prompt: final, model: id, width: d.width, height: d.height, seed, images: refsFor(id), signal: controller.signal });
        };
        let usedModel = current;
        let r: CloudResult;
        try {
          r = await attempt(usedModel);
        } catch (err) {
          // FLUX.2 bị bộ lọc an toàn chặn (thường gặp với nhân vật anime / ninja) → tự thử lại một lần bằng FLUX.1 schnell
          if (!(err instanceof CloudError && /bộ lọc an toàn/.test(err.message)) || paid || usedModel === "flux-1-schnell" || refs.length) throw err;
          usedModel = "flux-1-schnell";
          current = usedModel;
          setModel(usedModel);
          toast("FLUX.2 bị bộ lọc an toàn của Cloudflare chặn — đã tự thử lại bằng FLUX.1 schnell.", "info");
          r = await attempt(usedModel);
        }
        const url = URL.createObjectURL(r.blob);
        urls.current.push(url);
        made++;
        if (r.quota) setQuota(r.quota);
        setResults((prev) => [{ key: `${startedAt}-${i}`, blob: r.blob, url, seed: r.seed, width: r.width, height: r.height, ms: r.ms, params: { userPrompt: prompt.trim(), prompt: final, preset, width: r.width, height: r.height, model: usedModel, seed: r.seed } }, ...prev].slice(0, 24));
        setRunning({ done: i + 1, total: n });
      }
      await addJob({ userId, tool: "generate", status: "completed", startedAt, durationMs: now() - startedAt, summary: prompt.slice(0, 140), device: paid ? "gemini" : "cloudflare", outputs: made }).catch(() => undefined);
    } catch (e) {
      const cancelled = e instanceof DOMException && e.name === "AbortError";
      const message = cancelled ? "Đã huỷ." : e instanceof Error ? e.message : String(e);
      if (!cancelled) setError(message);
      else toast(made ? `Đã huỷ — giữ ${made} ảnh đã tạo.` : "Đã huỷ.", "info");
      if (e instanceof CloudError && e.status === 429 && quota) setQuota({ ...quota, used: quota.limit });
      await addJob({ userId, tool: "generate", status: cancelled ? "cancelled" : "failed", startedAt, durationMs: now() - startedAt, summary: prompt.slice(0, 140), error: cancelled ? undefined : message, device: paid ? "gemini" : "cloudflare", outputs: made }).catch(() => undefined);
    } finally {
      setRunning(null);
      abort.current = null;
    }
  }

  const isGemini = m.provider === "gemini";
  const disabled = !!running || (isGemini ? !config.gemini.enabled || !hasKey : !config.cloud.configured || left <= 0);
  return (
    <StudioPage title="Tạo ảnh từ mô tả" description="Mô tả ảnh muốn tạo càng cụ thể càng tốt (chủ thể, trang phục, màu sắc, bối cảnh, ánh sáng, góc chụp). Chọn FLUX (miễn phí) hoặc Gemini (trả phí, chính xác hơn, dùng key của bạn)." icon={<Sparkles />}>
      <CloudStatus config={config} quota={quota} isAdmin={isAdmin} />
      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel title="Thiết lập">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!disabled) void run();
            }}
          >
            <Field label="Mô tả ảnh (prompt)" htmlFor="gen-prompt" hint={isGemini ? "Gemini hiểu tiếng Việt và biết nhiều nhân vật, địa danh theo tên. Vẫn nên mô tả rõ bối cảnh, phong cách." : "Tiếng Anh cho kết quả sát nhất. Với FLUX hãy mô tả đặc điểm nhìn thấy thay vì chỉ gọi tên (vd. nhân vật: màu tóc, trang phục, đôi mắt…)."}>
              <Textarea id="gen-prompt" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Vd: anime man with spiky orange hair, six black piercings on his nose and ears, purple ripple-pattern eyes, black cloak with red clouds, standing in the rain, dramatic lighting" maxLength={2000} />
            </Field>
            <Field label="Ảnh tham chiếu (không bắt buộc)" htmlFor="gen-ref" hint="Cách chắc chắn nhất để ra ĐÚNG nhân vật / sản phẩm / phong cách: tải 1–4 ảnh mẫu rồi mô tả cảnh mới (vd. “the character from the reference image, eating ramen at night market”). Dùng FLUX.2 klein hoặc Gemini.">
              <div className="flex flex-wrap items-center gap-2">
                {refs.map((x, i) => (
                  <div key={x.url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.url} alt={`Ảnh tham chiếu ${i + 1}`} className="size-14 rounded border object-cover" />
                    <button type="button" aria-label="Bỏ ảnh tham chiếu" className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-destructive text-white" onClick={() => setRefs((p) => p.filter((y) => y !== x))}>
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
                {refs.length < (m.maxRefs || 4) && (
                  <Button id="gen-ref" type="button" size="sm" variant="outline" onClick={() => refInput.current?.click()}>
                    <ImagePlus /> Thêm ảnh
                  </Button>
                )}
                <input
                  ref={refInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      const [blob, hi] = await Promise.all([referenceImage(f, 512), referenceImage(f, 1024)]);
                      const url = URL.createObjectURL(blob);
                      urls.current.push(url);
                      setRefs((p) => [...p, { blob, hi, url }]);
                      if (!cloudModel(model)!.edit) setModel("flux-2-klein-4b");
                    } catch {
                      toast("Không đọc được ảnh tham chiếu.", "error");
                    }
                  }}
                />
              </div>
            </Field>
            <Field label="Mô hình AI" htmlFor="gen-model" hint={isGemini ? m.description : `${m.description} Ước tính ≈ ${imagesPerDay(model, dims.width, dims.height)} ảnh/ngày miễn phí cho cả Hub.`}>
              <Select id="gen-model" value={model} onChange={(e) => setModel(e.target.value as CloudModelId)}>
                {(["cloudflare", "gemini"] as const)
                  .filter((p) => p === "cloudflare" || config.gemini.enabled)
                  .map((p) => (
                    <optgroup key={p} label={PROVIDER_LABEL[p]}>
                      {CLOUD_MODELS.filter((x) => x.provider === p).map((x) => (
                        <option key={x.id} value={x.id} disabled={refs.length > 0 && !x.edit}>
                          {x.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </Select>
            </Field>
            {isGemini && <GeminiGate enabled={config.gemini.enabled} hasKey={hasKey} onChange={setHasKey} />}
            <Field label="Phong cách (preset)" htmlFor="gen-preset">
              <Select id="gen-preset" value={preset} onChange={(e) => setPreset(e.target.value)}>
                {STYLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
              <Field label="Kích thước" htmlFor="gen-size">
                <Select id="gen-size" value={m.sizes ? size : "1024x1024"} onChange={(e) => setSize(e.target.value)} disabled={!m.sizes}>
                  {CLOUD_SIZES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Số ảnh" htmlFor="gen-count">
                <Select id="gen-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} ảnh
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Seed" htmlFor="gen-seed" hint={!m.seed ? `${m.name} không hỗ trợ seed — mỗi lần tạo cho ảnh khác.` : "Để trống = ngẫu nhiên. Giữ seed + mô tả để tạo lại ảnh gần giống, chỉ sửa một chi tiết trong mô tả."}>
              <div className="flex gap-2">
                <Input id="gen-seed" inputMode="numeric" value={seedText} onChange={(e) => setSeedText(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={`0 – ${MAX_SEED}`} disabled={!m.seed} />
                <Button type="button" variant="outline" size="icon" disabled={!m.seed} title="Seed ngẫu nhiên" aria-label="Seed ngẫu nhiên" onClick={() => setSeedText(String(randomSeed()))}>
                  <Dices />
                </Button>
              </div>
            </Field>
            {error && (
              <Notice tone="error">
                <p>{error}</p>
                {/bộ lọc an toàn/.test(error) && (
                  <div className="mt-2 space-y-1.5">
                    <p className="text-xs">Mẹo: mô tả ngoại hình bằng tiếng Anh thay vì gọi tên nhân vật; tránh từ về đau đớn, máu, vũ khí, khuyên / xăm trên cơ thể. Mỗi mô hình có bộ lọc khác nhau — FLUX.1 schnell thường qua được.</p>
                    {!isGemini && model !== "flux-1-schnell" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!!running}
                        onClick={() => {
                          setModel("flux-1-schnell");
                          void run(undefined, "flux-1-schnell");
                        }}
                      >
                        Thử lại bằng FLUX.1 schnell
                      </Button>
                    )}
                  </div>
                )}
              </Notice>
            )}
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={disabled}>
                <Sparkles /> {running ? "Đang tạo…" : "Tạo ảnh"}
              </Button>
              {running && (
                <Button type="button" variant="outline" onClick={() => abort.current?.abort()}>
                  <Square /> Huỷ
                </Button>
              )}
            </div>
          </form>
        </Panel>

        <div className="space-y-4">
          {running && <ProgressBar value={running.done} max={running.total} label={`Đang tạo ảnh ${Math.min(running.done + 1, running.total)}/${running.total} bằng ${m.name}… (thường 3–30 giây mỗi ảnh)`} indeterminate={running.total === 1} />}
          {results.length === 0 ? (
            <Panel>
              <div className="grid min-h-80 place-items-center text-center text-sm text-muted-foreground">
                <div className="space-y-2">
                  <Sparkles className="mx-auto size-10 opacity-40" />
                  <p>Ảnh tạo ra sẽ hiện ở đây.</p>
                </div>
              </div>
            </Panel>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {results.map((r) => (
                <Panel key={r.key} className="space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.url} alt={String(r.params.userPrompt ?? "")} className="w-full rounded-lg border" width={r.width} height={r.height} />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {cloudModel(String(r.params.model))?.name}{cloudModel(String(r.params.model))?.seed && <> · seed <span className="font-mono">{r.seed}</span></>} · {r.width}×{r.height} · {formatMs(r.ms)}
                    </span>
                    <Button size="sm" variant="ghost" disabled={disabled || !cloudModel(String(r.params.model))?.seed} onClick={() => void run(r.seed)} title="Tạo lại với cùng seed và mô tả hiện tại">
                      <RefreshCw /> Tạo lại seed này
                    </Button>
                  </div>
                  <ResultActions userId={userId} tool="generate" galleryLimit={config.galleryLimit} image={{ blob: r.blob, width: r.width, height: r.height, params: r.params, name: `${String(r.params.userPrompt ?? "ai").slice(0, 40)}-${r.seed}` }} savedId={r.savedId} onSaved={(id) => setResults((prev) => prev.map((x) => (x.key === r.key ? { ...x, savedId: id } : x)))} />
                </Panel>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Không mô hình AI nào đảm bảo đúng 100% mô tả. Nếu một chi tiết sai: giữ seed, viết chi tiết đó rõ hơn (đặt lên đầu câu) rồi tạo lại.</p>
        </div>
      </div>
    </StudioPage>
  );
}
