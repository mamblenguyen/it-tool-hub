import "server-only";

/** Gọi nguồn ngoài có đệm trong bộ nhớ; nguồn lỗi thì trả bản cũ, chưa có bản nào thì null. */
const store = new Map<string, { at: number; value: unknown }>();
const MAX_ENTRIES = 500;

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T | null>): Promise<T | null> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  try {
    const value = await load();
    if (value === null) throw new Error("dữ liệu không đúng định dạng");
    if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value!);
    store.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return (hit?.value as T | undefined) ?? null;
  }
}

export async function fetchSource(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (compatible; ITToolHub/1.0)" } });
  if (!res.ok) throw new Error(`nguồn trả về ${res.status}`);
  return res;
}
