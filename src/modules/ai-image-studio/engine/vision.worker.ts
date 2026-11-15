/// <reference lib="webworker" />
// Xoá nền (U²-Net — mô hình mặc định của rembg — chạy trực tiếp bằng onnxruntime-web; MODNet qua Transformers.js)
// và phóng to ảnh (Swin2SR ×2 / ×4) bằng Transformers.js, chạy ngay trên trình duyệt:
// GPU qua WebGPU nếu có, nếu không thì CPU (WebAssembly, chậm hơn). Mô hình tải một lần từ Hugging Face rồi được
// Transformers.js lưu trong bộ nhớ đệm của trình duyệt. Phóng to xử lý theo từng mảnh để không tràn bộ nhớ.
import * as ort from "onnxruntime-web/webgpu";
import { env, pipeline, RawImage } from "@huggingface/transformers";
import { fileUrl } from "../lib/models";
import { fetchModel } from "./model-cache";
import { planTiles } from "../lib/tiles";
import type { VisionRequest, VisionResponse } from "./vision-protocol";

type Device = "webgpu" | "wasm";
type Pipe = (input: unknown) => Promise<unknown>;

const post = (msg: VisionResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);
const pipes = new Map<string, Promise<Pipe>>();
const cancelled = new Set<number>();
let devicePromise: Promise<Device> | null = null;

function device(): Promise<Device> {
  devicePromise ??= (async () => {
    try {
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
      return gpu && (await gpu.requestAdapter()) ? "webgpu" : "wasm";
    } catch {
      return "wasm";
    }
  })();
  return devicePromise;
}


async function getPipe(id: number, task: "background-removal" | "image-to-image", host: string, repo: string, cpu = false): Promise<{ run: Pipe; dev: Device }> {
  const dev: Device = cpu ? "wasm" : await device();
  const key = `${task}|${host}|${repo}|${dev}`;
  let p = pipes.get(key);
  if (!p) {
    env.remoteHost = `${host}/`;
    env.allowLocalModels = false;
    p = pipeline(task, repo, {
      device: dev,
      dtype: "fp32",
      progress_callback: (x: { status?: string; file?: string; loaded?: number; total?: number }) => {
        if (x.status === "progress" && x.file) post({ type: "progress", id, stage: "download", file: x.file, loaded: x.loaded ?? 0, total: x.total ?? 0, device: dev });
      },
    } as never) as unknown as Promise<Pipe>;
    pipes.set(key, p);
    p.catch(() => pipes.delete(key)); // lỗi mạng: lần sau thử lại
  }
  post({ type: "progress", id, stage: "load", loaded: 0, total: 1, device: dev });
  return { run: await p, dev };
}

class Cancelled extends Error {}

// ---------- U²-Net (rembg) ----------
const U2_SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const u2sessions = new Map<string, Promise<ort.InferenceSession>>();

function u2session(id: number, host: string, repo: string, dev: Device) {
  const key = `${host}|${repo}|${dev}`;
  let s = u2sessions.get(key);
  if (!s) {
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    s = fetchModel(fileUrl(host, repo, "onnx/model.onnx"), "onnx/model.onnx", (p) => post({ type: "progress", id, stage: "download", file: p.file, loaded: p.loaded, total: p.total, device: dev })).then((bytes) => {
      post({ type: "progress", id, stage: "load", loaded: 0, total: 1, device: dev });
      return ort.InferenceSession.create(bytes, { executionProviders: dev === "webgpu" ? ["webgpu", "wasm"] : ["wasm"], graphOptimizationLevel: "all" });
    });
    u2sessions.set(key, s);
    s.catch(() => u2sessions.delete(key));
  }
  return s;
}

/** Mask chủ thể (0..255, kích thước ảnh gốc) như rembg: resize 320×320, chuẩn hoá ImageNet, lấy đầu ra đầu tiên, min-max. */
async function u2netMask(session: ort.InferenceSession, img: { data: Uint8ClampedArray; width: number; height: number }) {
  const src = new OffscreenCanvas(img.width, img.height);
  src.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const small = new OffscreenCanvas(U2_SIZE, U2_SIZE);
  const sctx = small.getContext("2d", { willReadFrequently: true })!;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(src, 0, 0, U2_SIZE, U2_SIZE);
  const px = sctx.getImageData(0, 0, U2_SIZE, U2_SIZE).data;
  let max = 1;
  for (let i = 0; i < px.length; i++) if (i % 4 !== 3 && px[i] > max) max = px[i];
  const plane = U2_SIZE * U2_SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) input[c * plane + i] = (px[i * 4 + c] / max - MEAN[c]) / STD[c];
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, U2_SIZE, U2_SIZE]) });
  const pred = out[session.outputNames[0]].data as Float32Array;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < plane; i++) {
    lo = Math.min(lo, pred[i]);
    hi = Math.max(hi, pred[i]);
  }
  const maskSmall = new ImageData(U2_SIZE, U2_SIZE);
  for (let i = 0; i < plane; i++) {
    const v = Math.round(((pred[i] - lo) / (hi - lo || 1)) * 255);
    maskSmall.data[i * 4] = v;
    maskSmall.data[i * 4 + 1] = v;
    maskSmall.data[i * 4 + 2] = v;
    maskSmall.data[i * 4 + 3] = 255;
  }
  sctx.putImageData(maskSmall, 0, 0);
  const big = new OffscreenCanvas(img.width, img.height);
  const bctx = big.getContext("2d", { willReadFrequently: true })!;
  bctx.imageSmoothingQuality = "high";
  bctx.drawImage(small, 0, 0, img.width, img.height);
  const m = bctx.getImageData(0, 0, img.width, img.height).data;
  const alpha = new Uint8ClampedArray(img.width * img.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = m[i * 4];
  return alpha;
}


self.addEventListener("message", async (event: MessageEvent<VisionRequest>) => {
  const msg = event.data;
  if (msg.type === "cancel") {
    cancelled.add(msg.id);
    return;
  }
  const t0 = performance.now();
  try {
    if (msg.type === "background" && /u-?2-?net/i.test(msg.repo)) {
      const dev: Device = msg.cpu ? "wasm" : await device();
      const session = await u2session(msg.id, msg.host, msg.repo, dev);
      post({ type: "progress", id: msg.id, stage: "run", loaded: 0, total: 1, device: dev });
      const alpha = await u2netMask(session, msg.image);
      if (cancelled.has(msg.id)) throw new Cancelled();
      post({ type: "mask", id: msg.id, alpha, width: msg.image.width, height: msg.image.height, device: dev, ms: Math.round(performance.now() - t0) }, [alpha.buffer]);
      return;
    }
    if (msg.type === "background") {
      const input = new RawImage(msg.image.data, msg.image.width, msg.image.height, 4);
      const { run, dev } = await getPipe(msg.id, "background-removal", msg.host, msg.repo, msg.cpu);
      post({ type: "progress", id: msg.id, stage: "run", loaded: 0, total: 1, device: dev });
      const out = (await run(input)) as RawImage;
      if (cancelled.has(msg.id)) throw new Cancelled();
      // kết quả: ảnh RGBA cùng kích thước, kênh alpha là mask chủ thể
      const rgba = out.channels === 4 ? out : out.rgba();
      const alpha = new Uint8ClampedArray(rgba.width * rgba.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba.data[i * 4 + 3];
      post({ type: "mask", id: msg.id, alpha, width: rgba.width, height: rgba.height, device: dev, ms: Math.round(performance.now() - t0) }, [alpha.buffer]);
      return;
    }
    if (msg.type === "upscale") {
      const { run, dev } = await getPipe(msg.id, "image-to-image", msg.host, msg.repo, msg.cpu);
      const { width, height, data } = msg.image;
      const scale = msg.scale;
      const W = width * scale;
      const H = height * scale;
      const out = new Uint8ClampedArray(W * H * 4);
      const src = new RawImage(data, width, height, 4).rgb();
      const tiles = planTiles(width, height, msg.tile, 16);
      for (let i = 0; i < tiles.length; i++) {
        if (cancelled.has(msg.id)) throw new Cancelled();
        post({ type: "progress", id: msg.id, stage: "run", loaded: i, total: tiles.length, device: dev });
        const { core, input } = tiles[i];
        const crop = await src.crop([input.x, input.y, input.x + input.w - 1, input.y + input.h - 1]);
        const up = ((await run(crop)) as RawImage).rgb();
        // mô hình có thể đệm ảnh lên bội số của cửa sổ → chỉ đọc đúng phần lõi
        const offX = (core.x - input.x) * scale;
        const offY = (core.y - input.y) * scale;
        for (let y = 0; y < core.h * scale; y++) {
          const sy = offY + y;
          if (sy >= up.height) break;
          for (let x = 0; x < core.w * scale; x++) {
            const sx = offX + x;
            if (sx >= up.width) break;
            const s = (sy * up.width + sx) * 3;
            const d = ((core.y * scale + y) * W + core.x * scale + x) * 4;
            out[d] = up.data[s];
            out[d + 1] = up.data[s + 1];
            out[d + 2] = up.data[s + 2];
            out[d + 3] = 255;
          }
        }
      }
      post({ type: "progress", id: msg.id, stage: "run", loaded: tiles.length, total: tiles.length, device: dev });
      post({ type: "upscaled", id: msg.id, image: { data: out, width: W, height: H }, device: dev, ms: Math.round(performance.now() - t0) }, [out.buffer]);
    }
  } catch (e) {
    if (e instanceof Cancelled) post({ type: "cancelled", id: msg.id });
    else {
      const m = e instanceof Error ? e.message : String(e);
      post({ type: "error", id: msg.id, message: /memory|allocation/i.test(m) ? `Không đủ bộ nhớ — thử ảnh nhỏ hơn hoặc mảnh nhỏ hơn. (${m.slice(0, 160)})` : m.slice(0, 400) });
    }
  } finally {
    cancelled.delete(msg.id);
  }
});
