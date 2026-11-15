// Tải file mô hình ONNX một lần rồi lưu trong Cache Storage của trình duyệt (dùng chung cho các worker AI).
// Ghi THẲNG xuống cache theo luồng để không giữ nhiều bản sao trong RAM (UNet 1.7 GB từng làm trình duyệt hết bộ nhớ).

export const MODEL_CACHE = "ai-image-studio-models-v1";
const CACHE = MODEL_CACHE;
export type OnProgress = (p: { stage: "download" | "cache"; file: string; loaded: number; total: number }) => void;

export async function fetchModel(url: string, file: string, onProgress: OnProgress): Promise<Uint8Array> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      onProgress({ stage: "cache", file, loaded: 1, total: 1 });
      return new Uint8Array(await hit.arrayBuffer());
    }
  } catch {
    cache = null; // trình duyệt chặn Cache Storage (vd. chế độ ẩn danh): vẫn tải được, chỉ không lưu lại
  }
  const res = await fetch(url, { mode: "cors", credentials: "omit" });
  if (!res.ok || !res.body) throw new Error(`Không tải được ${file} (HTTP ${res.status}). Kiểm tra mạng hoặc địa chỉ mô hình trong Cài đặt tool.`);
  const total = Number(res.headers.get("content-length")) || 0;
  let size = 0;
  let last = 0;
  const count = (n: number) => {
    size += n;
    if (size - last > 4_000_000) {
      last = size;
      onProgress({ stage: "download", file, loaded: size, total });
    }
  };

  if (cache) {
    // Ghi THẲNG xuống Cache Storage theo luồng (không giữ thêm bản sao trong RAM — UNet 1.7 GB), xong mới đọc lại một lần.
    // Giữ 2–3 bản sao cùng lúc từng làm trình duyệt hết bộ nhớ ở lần tải đầu.
    const counted = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform: (chunk, ctl) => (count(chunk.length), ctl.enqueue(chunk)) }));
    let saved = false;
    try {
      await cache.put(url, new Response(counted, { headers: { "content-type": "application/octet-stream", "content-length": String(total) } }));
      saved = true;
    } catch (e) {
      if (/quota/i.test(String(e))) throw new Error("QuotaExceeded: ổ đĩa không đủ chỗ để lưu mô hình.");
    }
    onProgress({ stage: "download", file, loaded: size, total: total || size });
    const stored = saved ? await cache.match(url) : null;
    if (stored) return new Uint8Array(await stored.arrayBuffer());
    // ghi cache lỗi giữa chừng (không phải hết chỗ): tải lại không qua cache
    return fetchModelNoCache(url, file, onProgress);
  }
  return readAll(res, file, total, onProgress);
}

async function fetchModelNoCache(url: string, file: string, onProgress: OnProgress) {
  const res = await fetch(url, { mode: "cors", credentials: "omit" });
  if (!res.ok || !res.body) throw new Error(`Không tải được ${file} (HTTP ${res.status}).`);
  return readAll(res, file, Number(res.headers.get("content-length")) || 0, onProgress);
}

/** Đọc toàn bộ phản hồi vào một buffer (khi không dùng được Cache Storage), có báo tiến trình. */
async function readAll(res: Response, file: string, total: number, onProgress: OnProgress): Promise<Uint8Array> {
  const reader = res.body!.getReader();
  let buffer = new Uint8Array(total || 64 * 1024 * 1024);
  let size = 0;
  let last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > buffer.length) {
      const bigger = new Uint8Array(Math.max(buffer.length * 2, size + value.length));
      bigger.set(buffer.subarray(0, size));
      buffer = bigger;
    }
    buffer.set(value, size);
    size += value.length;
    if (size - last > 4_000_000) {
      last = size;
      onProgress({ stage: "download", file, loaded: size, total });
    }
  }
  onProgress({ stage: "download", file, loaded: size, total: total || size });
  return size === buffer.length ? buffer : buffer.slice(0, size);
}
