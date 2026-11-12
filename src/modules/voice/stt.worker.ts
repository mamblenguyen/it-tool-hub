/// <reference lib="webworker" />
// Speech-to-text runs here, off the main thread, so the page stays responsive during long transcriptions.
// The Whisper model is downloaded from Hugging Face on first use and cached by the browser (Cache Storage).
import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { sttModel } from "./stt-models";

export type SttRequest =
  | { type: "load"; model: string }
  | { type: "transcribe"; id: number; audio: Float32Array; language: string };

export type SttResponse =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready"; device: "webgpu" | "wasm" }
  | { type: "result"; id: number; text: string; chunks: { start: number; end: number; text: string }[] }
  | { type: "error"; id?: number; message: string };

type AsrOutput = { text: string; chunks?: { timestamp: [number, number | null]; text: string }[] };

let transcriber: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModel = "";
let device: "webgpu" | "wasm" = "wasm";

const post = (msg: SttResponse) => (self as unknown as Worker).postMessage(msg);

async function hasWebGPU() {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    return !!(gpu && (await gpu.requestAdapter()));
  } catch {
    return false;
  }
}

async function create(model: string, target: "webgpu" | "wasm") {
  const progress_callback = (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === "progress" && p.file) post({ type: "progress", file: p.file, loaded: p.loaded ?? 0, total: p.total ?? 0 });
  };
  return (await pipeline("automatic-speech-recognition", model, {
    device: target,
    dtype: sttModel(model).dtype[target] as never,
    progress_callback,
  })) as AutomaticSpeechRecognitionPipeline;
}

async function load(model: string) {
  if (transcriber && loadedModel === model) return post({ type: "ready", device });
  await transcriber?.dispose();
  transcriber = null;
  device = (await hasWebGPU()) ? "webgpu" : "wasm";
  try {
    transcriber = await create(model, device);
  } catch (e) {
    if (device !== "webgpu") throw e;
    // some GPUs / drivers cannot run every operator: fall back to the CPU instead of failing
    console.warn("WebGPU failed, falling back to WASM", e);
    device = "wasm";
    transcriber = await create(model, device);
  }
  loadedModel = model;
  post({ type: "ready", device });
}

const run = (audio: Float32Array, language: string, timestamps: boolean) =>
  transcriber!(audio, {
    language,
    task: "transcribe",
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: timestamps,
  }) as Promise<AsrOutput>;

self.addEventListener("message", async (event: MessageEvent<SttRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "load") {
      await load(msg.model);
      return;
    }
    if (!transcriber) throw new Error("Chưa tải mô hình nhận dạng");
    let out: AsrOutput;
    try {
      out = await run(msg.audio, msg.language, true);
    } catch (e) {
      if (device !== "webgpu") throw e;
      // an operator the GPU cannot run may only fail at inference time: retry once on the CPU
      console.warn("WebGPU inference failed, retrying on WASM", e);
      await transcriber.dispose();
      device = "wasm";
      transcriber = await create(loadedModel, device);
      post({ type: "ready", device });
      out = await run(msg.audio, msg.language, true);
    }
    // Fine-tuned models occasionally lose text when asked for timestamps: retry once without them.
    if (!out.text.trim()) out = await run(msg.audio, msg.language, false);
    const chunks = (out.chunks ?? []).map((c) => ({ start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? c.timestamp[0] ?? 0, text: c.text }));
    post({ type: "result", id: msg.id, text: out.text.trim(), chunks });
  } catch (e) {
    post({ type: "error", id: msg.type === "transcribe" ? msg.id : undefined, message: e instanceof Error ? e.message : String(e) });
  }
});
