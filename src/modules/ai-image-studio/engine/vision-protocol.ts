// Giao thức tin nhắn giữa giao diện và vision.worker.ts (xoá nền, phóng to)

export type VisionImage = { data: Uint8ClampedArray; width: number; height: number };

export type VisionRequest =
  /** cpu: chạy bằng WebAssembly — dùng trong worker riêng chưa khởi tạo WebGPU (dự phòng khi GPU không chạy được mô hình) */
  | { type: "background"; id: number; host: string; repo: string; image: VisionImage; cpu?: boolean }
  | { type: "upscale"; id: number; host: string; repo: string; scale: number; image: VisionImage; tile: number; cpu?: boolean }
  | { type: "cancel"; id: number };

export type VisionResponse =
  | { type: "progress"; id: number; stage: "download" | "load" | "run"; file?: string; loaded: number; total: number; device?: string }
  | { type: "mask"; id: number; alpha: Uint8ClampedArray; width: number; height: number; device: string; ms: number }
  | { type: "upscaled"; id: number; image: VisionImage; device: string; ms: number }
  | { type: "cancelled"; id: number }
  | { type: "error"; id: number; message: string };
