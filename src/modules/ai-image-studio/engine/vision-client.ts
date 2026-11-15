"use client";
// Điều khiển vision.worker.ts (xoá nền, phóng to). Hai worker:
// - "gpu": dùng WebGPU nếu máy có (nhanh).
// - "cpu": WebAssembly, KHÔNG bao giờ khởi tạo WebGPU. Cần worker riêng vì khi WebGPU đã khởi tạo, onnxruntime vẫn đẩy phép
//   tính lên GPU dù yêu cầu CPU. Dùng khi card không chạy được mô hình (vd. vượt giới hạn storage buffer của WebGPU).
// Mô hình đã lỗi GPU được nhớ trong phiên → lần sau chạy CPU luôn.
import type { VisionImage, VisionRequest, VisionResponse } from "./vision-protocol";

export type VisionProgress = { stage: "download" | "load" | "run"; file?: string; loaded: number; total: number; device?: string };
type Pending = { onProgress: (p: VisionProgress) => void; resolve: (r: VisionResponse) => void; reject: (e: Error) => void };
type Kind = "gpu" | "cpu";

const workers: Record<Kind, Worker | null> = { gpu: null, cpu: null };
const pending = new Map<number, Pending & { kind: Kind }>();
const gpuFailed = new Set<string>();
/** id công khai (để huỷ) → id đang chạy thật (đổi khi chạy lại bằng CPU) */
const active = new Map<number, { id: number; kind: Kind }>();
let nextId = 1;

/** Lỗi do giới hạn / driver WebGPU (không phải lỗi dữ liệu) → chạy lại bằng CPU sẽ được. */
export const isGpuLimitError = (m: string) => /webgpu|shader|storage buffer|GPUDevice|GPUBuffer|maxStorage|device lost/i.test(m);

function getWorker(kind: Kind) {
  const existing = workers[kind];
  if (existing) return existing;
  const w = new Worker(new URL("./vision.worker.ts", import.meta.url), { type: "module", name: `ai-studio-vision-${kind}` });
  w.onmessage = (e: MessageEvent<VisionResponse>) => {
    const m = e.data;
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === "progress") return p.onProgress({ stage: m.stage, file: m.file, loaded: m.loaded, total: m.total, device: m.device });
    pending.delete(m.id);
    if (m.type === "error") p.reject(new Error(m.message));
    else p.resolve(m);
  };
  w.onerror = (e) => {
    const err = new Error(`Worker AI gặp lỗi: ${e.message || "không rõ"}`);
    for (const [id, p] of pending) {
      if (p.kind !== kind) continue;
      p.reject(err);
      pending.delete(id);
    }
    w.terminate();
    workers[kind] = null;
  };
  workers[kind] = w;
  return w;
}

function dispatch(kind: Kind, build: (id: number, cpu: boolean) => VisionRequest, transfer: Transferable[], onProgress: (p: VisionProgress) => void) {
  const id = nextId++;
  const done = new Promise<VisionResponse>((resolve, reject) => pending.set(id, { onProgress, resolve, reject, kind }));
  getWorker(kind).postMessage(build(id, kind === "cpu"), transfer);
  return { id, done };
}

function request(repo: string, image: VisionImage, build: (id: number, cpu: boolean, img: VisionImage) => VisionRequest, onProgress: (p: VisionProgress) => void) {
  const publicId = nextId++;
  const copy = () => ({ data: new Uint8ClampedArray(image.data), width: image.width, height: image.height });
  const run = (kind: Kind) => {
    const img = copy();
    const r = dispatch(kind, (id, cpu) => build(id, cpu, img), [img.data.buffer], onProgress);
    active.set(publicId, { id: r.id, kind });
    return r.done;
  };
  const first: Kind = gpuFailed.has(repo) ? "cpu" : "gpu";
  const done = run(first)
    .catch((e: Error) => {
      if (first === "cpu" || !isGpuLimitError(e.message)) throw e;
      // card không chạy được mô hình này trên WebGPU → chạy lại bằng CPU (chậm hơn nhưng chắc chắn)
      console.warn("WebGPU không chạy được mô hình, chuyển sang CPU:", e.message);
      gpuFailed.add(repo);
      onProgress({ stage: "load", loaded: 0, total: 1, device: "wasm" });
      return run("cpu");
    })
    .finally(() => active.delete(publicId));
  return { id: publicId, done };
}

export const visionEngine = {
  removeBackground(host: string, repo: string, image: VisionImage, onProgress: (p: VisionProgress) => void) {
    return request(repo, image, (id, cpu, img) => ({ type: "background", id, host, repo, image: img, cpu }), onProgress);
  },
  upscale(host: string, repo: string, scale: number, image: VisionImage, tile: number, onProgress: (p: VisionProgress) => void) {
    return request(repo, image, (id, cpu, img) => ({ type: "upscale", id, host, repo, scale, image: img, tile, cpu }), onProgress);
  },
  cancel(publicId: number) {
    const a = active.get(publicId);
    if (a) workers[a.kind]?.postMessage({ type: "cancel", id: a.id } satisfies VisionRequest);
  },
};
