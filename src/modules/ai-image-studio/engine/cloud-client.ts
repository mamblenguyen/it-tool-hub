"use client";
// Gọi API tạo / sửa ảnh của Hub (/api/ai-image-studio/generate → Cloudflare Workers AI). Token nằm ở server.
import type { CloudModelId } from "../lib/cloud-models";
import type { Quota } from "../lib/types";

export type CloudJob = { prompt: string; model: CloudModelId; width: number; height: number; seed?: number; images?: Blob[]; signal?: AbortSignal };
export type CloudResult = { blob: Blob; seed: number; model: string; quota: Quota | null; ms: number; width: number; height: number };

export class CloudError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function generateCloud(job: CloudJob): Promise<CloudResult> {
  const fd = new FormData();
  fd.append("prompt", job.prompt);
  fd.append("model", job.model);
  fd.append("width", String(job.width));
  fd.append("height", String(job.height));
  if (job.seed !== undefined) fd.append("seed", String(job.seed));
  job.images?.forEach((img, i) => fd.append("image", img, `ref-${i}.${img.type === "image/png" ? "png" : "jpg"}`));
  const t0 = performance.now();
  let res: Response;
  try {
    res = await fetch("/api/ai-image-studio/generate", { method: "POST", body: fd, signal: job.signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new CloudError("Không kết nối được máy chủ Hub. Kiểm tra mạng rồi thử lại.", 0);
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new CloudError(data.error ?? `Lỗi ${res.status}`, res.status);
  }
  const used = Number(res.headers.get("X-Quota-Used"));
  const limit = Number(res.headers.get("X-Quota-Limit"));
  const blob = await res.blob();
  // kích thước thật của ảnh trả về (Gemini tự chọn độ phân giải theo tỉ lệ khung hình)
  let width = job.width;
  let height = job.height;
  try {
    const bitmap = await createImageBitmap(blob);
    width = bitmap.width;
    height = bitmap.height;
    bitmap.close();
  } catch {
    // giữ kích thước đã yêu cầu
  }
  return {
    blob,
    width,
    height,
    seed: Number(res.headers.get("X-Seed")),
    model: res.headers.get("X-Model") ?? job.model,
    quota: res.headers.has("X-Quota-Limit") && Number.isFinite(used) && limit ? { used, limit } : null,
    ms: Math.round(performance.now() - t0),
  };
}

/** Thu nhỏ ảnh tham chiếu về cạnh dài ≤ max (FLUX.2 trên Workers AI nhận ảnh ≤ 512 px), xuất JPEG (hoặc PNG nếu có trong suốt). */
export async function referenceImage(source: ImageBitmap | Blob, max = 512): Promise<Blob> {
  const bitmap = source instanceof Blob ? await createImageBitmap(source) : source;
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.max(16, Math.round(bitmap.width * k));
  c.height = Math.max(16, Math.round(bitmap.height * k));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  if (source instanceof Blob) bitmap.close();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Không xử lý được ảnh tham chiếu"))), "image/jpeg", 0.92));
}
