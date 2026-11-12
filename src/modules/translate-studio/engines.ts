// Free translation engines. Everything is called from the user's browser, never from a Vercel function:
// - no Vercel function time / bandwidth is used,
// - each user uses their own IP quota (Google's free endpoint blocks datacenter IPs such as Vercel's),
// - no API key and no cost.
import { splitIntoPieces, translatePieces, utf8Bytes, type LanguageCode } from "./text";

export type EngineId = "auto" | "google" | "mymemory" | "offline";

export const ENGINES: { id: EngineId; label: string; note: string }[] = [
  { id: "auto", label: "Tự động (khuyên dùng)", note: "Google → MyMemory → Offline: dùng cái đầu tiên chạy được" },
  { id: "google", label: "Google (miễn phí)", note: "Chất lượng cao, cần internet" },
  { id: "mymemory", label: "MyMemory (miễn phí)", note: "~5.000 ký tự/ngày mỗi người dùng, cần internet" },
  { id: "offline", label: "Offline trên máy (Opus-MT)", note: "Không giới hạn, riêng tư; tải ~100MB lần đầu" },
];

export const ENGINE_LABEL: Record<Exclude<EngineId, "auto">, string> = {
  google: "Google",
  mymemory: "MyMemory",
  offline: "Opus-MT (offline)",
};

const short = (lang: LanguageCode) => lang.slice(0, 2);

export const offlineModel = (source: LanguageCode, target: LanguageCode) => `Xenova/opus-mt-${short(source)}-${short(target)}`;

export type Progress = { label: string; percent: number | null };
type Options = { source: LanguageCode; target: LanguageCode; signal?: AbortSignal; onProgress?: (p: Progress) => void };

async function fetchJson(url: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(15_000);
  const combined = signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeout]) : (signal ?? timeout);
  const response = await fetch(url, { signal: combined });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

async function google(text: string, { source, target, signal, onProgress }: Options) {
  // Google keeps "\n" inside a request, so several lines can share one call (fewer requests, better context).
  const pieces = splitIntoPieces(text, { max: 1800, joinLines: true });
  return translatePieces(
    pieces,
    async (q) => {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${short(source)}&tl=${short(target)}&q=${encodeURIComponent(q)}`;
      const data = (await fetchJson(url, signal)) as [[string, string][]];
      if (!Array.isArray(data?.[0])) throw new Error("Phản hồi Google không hợp lệ");
      return data[0].map((part) => part[0] ?? "").join("");
    },
    (done, total) => onProgress?.({ label: `Google: ${done}/${total} đoạn`, percent: Math.round((done / total) * 100) }),
  );
}

async function myMemory(text: string, { source, target, signal, onProgress }: Options) {
  // MyMemory accepts at most 500 bytes per request and may merge lines, so send one line (or sentence group) at a time.
  const pieces = splitIntoPieces(text, { max: 480, measure: utf8Bytes });
  return translatePieces(
    pieces,
    async (q) => {
      const url = `https://api.mymemory.translated.net/get?langpair=${source}|${target}&q=${encodeURIComponent(q)}`;
      const data = (await fetchJson(url, signal)) as { responseStatus?: number | string; responseDetails?: string; quotaFinished?: boolean; responseData?: { translatedText?: string } };
      if (data.quotaFinished) throw new Error("MyMemory đã hết hạn mức miễn phí hôm nay");
      if (Number(data.responseStatus) !== 200 || !data.responseData?.translatedText) throw new Error(data.responseDetails || "MyMemory trả về lỗi");
      return data.responseData.translatedText;
    },
    (done, total) => onProgress?.({ label: `MyMemory: ${done}/${total} đoạn`, percent: Math.round((done / total) * 100) }),
  );
}

export type OfflineTranslator = (texts: string[], model: string, onDownload: (percent: number | null) => void) => Promise<string[]>;

async function offline(text: string, { source, target, onProgress }: Options, run: OfflineTranslator) {
  // Opus-MT is most accurate sentence by sentence; batch a few sentences per call to keep the UI responsive.
  const pieces = splitIntoPieces(text, { max: 300 });
  const model = offlineModel(source, target);
  const todo = pieces.map((p, i) => ({ i, text: p.text.trim() })).filter((p) => p.text);
  const results = new Map<number, string>();
  const BATCH = 4;
  for (let start = 0; start < todo.length; start += BATCH) {
    const batch = todo.slice(start, start + BATCH);
    const out = await run(batch.map((b) => b.text), model, (percent) => onProgress?.({ label: "Đang tải mô hình dịch offline (chỉ lần đầu)", percent }));
    batch.forEach((b, k) => results.set(b.i, out[k] ?? ""));
    onProgress?.({ label: `Offline: ${Math.min(start + BATCH, todo.length)}/${todo.length} câu`, percent: Math.round((Math.min(start + BATCH, todo.length) / todo.length) * 100) });
  }
  return pieces.map((p, i) => (results.has(i) ? (p.text.match(/^\s*/)?.[0] ?? "") + results.get(i) : p.text) + p.sep).join("");
}

/** Translates with the chosen engine; "auto" falls back to the next engine when one fails (offline, quota, blocked...). */
export async function translateText(text: string, engine: EngineId, options: Options, runOffline: OfflineTranslator): Promise<{ text: string; engine: Exclude<EngineId, "auto">; notes: string[] }> {
  const order: Exclude<EngineId, "auto">[] = engine === "auto" ? ["google", "mymemory", "offline"] : [engine];
  const notes: string[] = [];
  for (const id of order) {
    if (options.signal?.aborted) throw new DOMException("Đã hủy", "AbortError");
    try {
      const result = id === "google" ? await google(text, options) : id === "mymemory" ? await myMemory(text, options) : await offline(text, options, runOffline);
      if (!result.trim()) throw new Error("bản dịch rỗng");
      return { text: result, engine: id, notes };
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError" && options.signal?.aborted) throw e;
      notes.push(`${ENGINE_LABEL[id]}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(`Không dịch được. ${notes.join(" · ")}`);
}
