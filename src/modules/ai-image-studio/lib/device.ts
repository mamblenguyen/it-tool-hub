"use client";
// Kiểm tra khả năng của máy người dùng (chỉ đọc thông tin trình duyệt cho phép, không tạo số liệu giả)
// và bộ nhớ đệm mô hình trong trình duyệt.
import { useEffect, useState } from "react";
import { fileUrl, type ModelInfo } from "./models";

export type DeviceInfo = {
  webgpu: boolean;
  /** lý do không có WebGPU */
  reason?: string;
  vendor?: string;
  architecture?: string;
  description?: string;
  f16: boolean;
  maxBufferMB?: number;
  storage?: { usage: number; quota: number };
  persisted?: boolean;
  /** RAM (GB, làm tròn, Chrome/Edge) và số luồng CPU */
  memoryGB?: number;
  cores?: number;
  browser: string;
};

type GpuAdapter = { info?: { vendor?: string; architecture?: string; description?: string }; features: { has(f: string): boolean }; limits: { maxBufferSize: number } };

export async function detectDevice(): Promise<DeviceInfo> {
  const nav = navigator as Navigator & { gpu?: { requestAdapter(o?: object): Promise<GpuAdapter | null> }; deviceMemory?: number; userAgentData?: { brands?: { brand: string; version: string }[] } };
  const brand = nav.userAgentData?.brands?.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand));
  const info: DeviceInfo = { webgpu: false, f16: false, memoryGB: nav.deviceMemory, cores: nav.hardwareConcurrency, browser: brand ? `${brand.brand} ${brand.version}` : /Firefox\/(\d+)/.exec(navigator.userAgent)?.[0] ?? (/Safari/.test(navigator.userAgent) ? "Safari" : "Trình duyệt") };
  try {
    const est = await navigator.storage?.estimate?.();
    if (est) info.storage = { usage: est.usage ?? 0, quota: est.quota ?? 0 };
    info.persisted = await navigator.storage?.persisted?.();
  } catch {
    // bỏ qua
  }
  if (!window.isSecureContext) return { ...info, reason: "Trang phải mở qua HTTPS (hoặc localhost) mới dùng được WebGPU." };
  if (!nav.gpu) return { ...info, reason: "Trình duyệt này chưa hỗ trợ WebGPU. Dùng Chrome hoặc Edge bản mới (máy tính)." };
  try {
    const adapter = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return { ...info, reason: "Không tìm thấy card đồ hoạ dùng được (driver cũ, máy ảo, hoặc trình duyệt chặn GPU)." };
    return {
      ...info,
      webgpu: true,
      vendor: adapter.info?.vendor || undefined,
      architecture: adapter.info?.architecture || undefined,
      description: adapter.info?.description || undefined,
      f16: adapter.features.has("shader-f16"),
      maxBufferMB: Math.round(adapter.limits.maxBufferSize / 1048576),
    };
  } catch (e) {
    return { ...info, reason: `WebGPU lỗi: ${e instanceof Error ? e.message : e}` };
  }
}

export function useDevice(): DeviceInfo | null {
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  useEffect(() => {
    let alive = true;
    void detectDevice().then((d) => alive && setDevice(d));
    return () => {
      alive = false;
    };
  }, []);
  return device;
}

/** Xin trình duyệt giữ dữ liệu lâu dài (mô hình không bị xoá khi ổ đầy). Trả về đã được giữ hay chưa. */
export async function requestPersist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// ---------- bộ nhớ đệm mô hình ----------

export const SD_CACHE = "ai-image-studio-models-v1";
/** U²-Net do Studio tự tải (Cache Storage riêng); các mô hình khác do Transformers.js quản lý. */
const usesStudioCache = (m: ModelInfo) => m.id === "u2net";
const HF_CACHE = "transformers-cache";

/** Số file / dung lượng của mô hình đã có trong bộ nhớ đệm trình duyệt. */
export async function cachedStatus(model: ModelInfo, host: string, repo = model.repo): Promise<{ files: number; total: number; bytes: number; missing: string[] }> {
  try {
    if (usesStudioCache(model)) {
      const cache = await caches.open(SD_CACHE);
      let files = 0;
      let bytes = 0;
      const missing: string[] = [];
      for (const f of model.files) {
        const hit = await cache.match(fileUrl(host, repo, f.path));
        if (hit) {
          files++;
          bytes += Number(hit.headers.get("content-length")) || f.bytes;
        } else missing.push(f.path);
      }
      return { files, total: model.files.length, bytes, missing };
    }
    const cache = await caches.open(HF_CACHE);
    const keys = (await cache.keys()).filter((r) => r.url.includes(`/${repo}/`));
    const hasWeights = keys.some((r) => r.url.endsWith(".onnx"));
    return { files: hasWeights ? model.files.length : 0, total: model.files.length, bytes: hasWeights ? model.files.reduce((s, f) => s + f.bytes, 0) : 0, missing: hasWeights ? [] : model.files.map((f) => f.path) };
  } catch {
    return { files: 0, total: model.files.length, bytes: 0, missing: model.files.map((f) => f.path) };
  }
}

/** Xoá mô hình khỏi bộ nhớ đệm (giải phóng ổ đĩa). */
export async function deleteCached(model: ModelInfo, host: string, repo = model.repo) {
  if (usesStudioCache(model)) {
    const cache = await caches.open(SD_CACHE);
    for (const f of model.files) await cache.delete(fileUrl(host, repo, f.path));
    return;
  }
  const cache = await caches.open(HF_CACHE);
  for (const r of await cache.keys()) if (r.url.includes(`/${repo}/`)) await cache.delete(r);
}
