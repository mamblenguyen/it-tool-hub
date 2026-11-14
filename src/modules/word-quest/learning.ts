// Chế độ học từ — dữ liệu offline (public/games/word-quest/dictionary/definitions/<2 chữ cái đầu>.json, tải khi cần):
//   - nghĩa tiếng Việt, loại từ, phiên âm IPA, câu ví dụ có bản dịch: Wiktionary tiếng Việt (CC BY-SA 4.0)
//   - nghĩa tiếng Anh, chủ đề, tần suất, câu ví dụ tiếng Anh: Princeton WordNet 3.0
// Không gọi API dịch / AI. Không có dữ liệu → hiển thị "chưa có", không tự bịa nghĩa hay ví dụ.

export type Pos = "n" | "v" | "a" | "r";
/** Nghĩa tiếng Anh (WordNet) */
export type Definition = { pos: Pos; topic: string; freq: number; gloss: string; example: string };
/** Một mục nghĩa tiếng Việt (Wiktionary): nhãn loại từ, các nghĩa, ví dụ [tiếng Anh, bản dịch] */
export type ViSense = { pos: string; meanings: string[]; examples: { en: string; vi: string }[] };
export type WordEntry = { en: Definition[]; vi: ViSense[]; ipa: string | null };

type RawEntry = {
  en?: [Pos, string, number, string, string?][];
  vi?: [string, string[], [string, string][]][];
  ipa?: string;
};

const cache = new Map<string, Promise<Record<string, RawEntry>>>();

function loadShard(prefix: string): Promise<Record<string, RawEntry>> {
  if (!/^[a-z]{2}$/.test(prefix)) return Promise.resolve({});
  let p = cache.get(prefix);
  if (!p) {
    p = fetch(`/games/word-quest/dictionary/definitions/${prefix}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, RawEntry>>) : ({} as Record<string, RawEntry>)))
      .catch(() => {
        cache.delete(prefix);
        return {} as Record<string, RawEntry>;
      });
    cache.set(prefix, p);
  }
  return p;
}

export function parseEntry(raw: RawEntry): WordEntry {
  return {
    en: (raw.en ?? []).map(([pos, topic, freq, gloss, example]) => ({ pos, topic, freq, gloss, example: example ?? "" })),
    vi: (raw.vi ?? []).map(([pos, meanings, examples]) => ({ pos, meanings, examples: examples.map(([en, vi]) => ({ en, vi })) })),
    ipa: raw.ipa ?? null,
  };
}

/** Nghĩa (Anh + Việt), IPA, ví dụ của các từ; tải theo 2 chữ cái đầu, có cache. Từ không có dữ liệu: không có trong kết quả. */
export async function definitionsFor(words: readonly string[]): Promise<Record<string, WordEntry>> {
  const prefixes = [...new Set(words.map((w) => w.slice(0, 2)))];
  const shards = Object.fromEntries(await Promise.all(prefixes.map(async (p) => [p, await loadShard(p)] as const)));
  const out: Record<string, WordEntry> = {};
  for (const w of words) {
    const raw = shards[w.slice(0, 2)]?.[w];
    if (raw) out[w] = parseEntry(raw);
  }
  return out;
}

/** Nhãn loại từ tiếng Việt của Wiktionary ứng với loại từ của WordNet */
const VI_POS: Record<Pos, RegExp> = { n: /danh từ/i, v: /động từ/i, a: /tính từ/i, r: /(phó|trạng) từ/i };

/**
 * Các nghĩa tiếng Việt, loại từ phổ biến nhất lên trước (theo tần suất WordNet của từ):
 * vd. "brave" → Tính từ "can đảm" trước Danh từ "chiến sĩ da đỏ".
 */
export function vietnameseSenses(entry: WordEntry): ViSense[] {
  const order = entry.en.map((d) => d.pos);
  const rank = (s: ViSense) => {
    const i = order.findIndex((p) => VI_POS[p].test(s.pos));
    return i < 0 ? order.length : i;
  };
  return [...entry.vi].sort((a, b) => rank(a) - rank(b));
}

/** Nghĩa tiếng Việt ngắn gọn (để hiện trên thẻ / danh sách), null nếu chưa có. */
export function vietnameseMeaning(entry: WordEntry | undefined, max = 3): string | null {
  if (!entry?.vi.length) return null;
  const meanings = vietnameseSenses(entry).flatMap((s) => s.meanings);
  return [...new Set(meanings)].slice(0, max).join("; ");
}

/** Câu ví dụ: ưu tiên ví dụ có bản dịch tiếng Việt (Wiktionary), sau đó ví dụ tiếng Anh của WordNet. */
export function exampleOf(entry: WordEntry | undefined): { en: string; vi: string | null } | null {
  if (!entry) return null;
  for (const s of vietnameseSenses(entry)) {
    const ex = s.examples.find((e) => e.en && e.vi) ?? s.examples.find((e) => e.en);
    if (ex) return { en: ex.en, vi: ex.vi || null };
  }
  const en = entry.en.find((d) => d.example)?.example;
  return en ? { en, vi: null } : null;
}

export const POS_LABEL: Record<Pos, string> = { n: "danh từ", v: "động từ", a: "tính từ", r: "trạng từ" };

/** Nhóm chủ đề (từ lexicographer file của WordNet) để lọc. */
export const TOPICS: Record<string, string> = {
  animal: "Động vật", plant: "Thực vật", food: "Ăn uống", body: "Cơ thể", person: "Con người", artifact: "Đồ vật", location: "Nơi chốn",
  feeling: "Cảm xúc", emotion: "Cảm xúc", communication: "Giao tiếp", cognition: "Tư duy", time: "Thời gian", weather: "Thời tiết",
  phenomenon: "Hiện tượng", substance: "Vật chất", motion: "Chuyển động", act: "Hành động", contact: "Hành động", competition: "Thi đấu",
  possession: "Sở hữu", social: "Xã hội", group: "Nhóm", quantity: "Số lượng", shape: "Hình dạng", state: "Trạng thái", attribute: "Tính chất",
  all: "Mô tả", pert: "Mô tả", change: "Thay đổi", creation: "Sáng tạo", perception: "Cảm nhận", consumption: "Ăn uống", stative: "Trạng thái",
  event: "Sự kiện", object: "Tự nhiên", process: "Quá trình", relation: "Quan hệ", motive: "Động cơ", Tops: "Khái quát",
};
export const topicLabel = (topic: string) => TOPICS[topic] ?? "Khác";
export const topicOf = (entry: WordEntry | undefined) => (entry?.en[0] ? topicLabel(entry.en[0].topic) : null);

export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Dễ", medium: "Vừa", hard: "Khó" };

/** Độ khó ước lượng: từ ngắn và phổ biến (tần suất WordNet cao) là dễ; từ dài / hiếm / không có nghĩa là khó. */
export function difficultyOf(word: string, entry?: WordEntry): Difficulty {
  if (!entry || (!entry.en.length && !entry.vi.length)) return "hard";
  const freq = entry.en.reduce((s, d) => s + d.freq, 0);
  if (freq >= 5 && word.length <= 6) return "easy";
  if (freq >= 1 || word.length <= 5) return "medium";
  return "hard";
}
