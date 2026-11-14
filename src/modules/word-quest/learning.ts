// Chế độ học từ: nghĩa tiếng Anh từ WordNet 3.0 (offline, public/games/word-quest/dictionary/definitions/<chữ cái>.json, tải theo
// chữ cái đầu khi cần). Không gọi API dịch / AI. Từ không có trong WordNet → báo "chưa có nghĩa", không tự bịa.

export type Definition = { pos: "n" | "v" | "a" | "r"; topic: string; freq: number; gloss: string };
type Raw = [Definition["pos"], string, number, string][];

const cache = new Map<string, Promise<Record<string, Raw>>>();

function loadLetter(letter: string): Promise<Record<string, Raw>> {
  if (!/^[a-z]$/.test(letter)) return Promise.resolve({});
  let p = cache.get(letter);
  if (!p) {
    p = fetch(`/games/word-quest/dictionary/definitions/${letter}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, Raw>>) : ({} as Record<string, Raw>)))
      .catch(() => {
        cache.delete(letter);
        return {} as Record<string, Raw>;
      });
    cache.set(letter, p);
  }
  return p;
}

export async function definitionsFor(words: readonly string[]): Promise<Record<string, Definition[]>> {
  const out: Record<string, Definition[]> = {};
  const letters = [...new Set(words.map((w) => w[0]))];
  const chunks = await Promise.all(letters.map(loadLetter));
  const byLetter = Object.fromEntries(letters.map((l, i) => [l, chunks[i]]));
  for (const w of words) {
    const raw = byLetter[w[0]]?.[w];
    if (raw) out[w] = raw.map(([pos, topic, freq, gloss]) => ({ pos, topic, freq, gloss }));
  }
  return out;
}

export const POS_LABEL: Record<Definition["pos"], string> = { n: "danh từ", v: "động từ", a: "tính từ", r: "trạng từ" };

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

export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Dễ", medium: "Vừa", hard: "Khó" };

/** Độ khó ước lượng: từ ngắn và phổ biến (tần suất WordNet cao) là dễ; từ dài / hiếm / không có nghĩa là khó. */
export function difficultyOf(word: string, defs?: Definition[]): Difficulty {
  const freq = defs?.reduce((s, d) => s + d.freq, 0) ?? 0;
  if (!defs?.length) return "hard";
  if (freq >= 5 && word.length <= 6) return "easy";
  if (freq >= 1 || word.length <= 5) return "medium";
  return "hard";
}
