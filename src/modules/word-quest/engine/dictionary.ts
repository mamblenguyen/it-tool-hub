// Từ điển offline (adapter): kiểm tra từ hợp lệ và tìm từ có thể ghép từ một nhóm chữ.
// Nguồn mặc định: public/games/word-quest/dictionary/words.txt (ENABLE, public domain) — tải một lần, giữ trong bộ nhớ.
// Có thể thay bằng nguồn khác miễn là cài đặt WordChecker.
import { MIN_WORD_LETTERS } from "../config";

export interface WordChecker {
  has(word: string): boolean;
  /** Các từ ghép được từ nhóm chữ (mỗi phần tử là "a".."z" hoặc "qu"), dài nhất trước. */
  findWords(letters: readonly string[], limit?: number): string[];
  readonly size: number;
}

export const normalizeWord = (word: string) => word.trim().toLowerCase().normalize("NFC");

/** Đếm chữ cái của một nhóm ô ("qu" tính là q + u). */
function letterCounts(letters: readonly string[]) {
  const counts = new Map<string, number>();
  for (const tile of letters) for (const ch of tile) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

export class SetDictionary implements WordChecker {
  private readonly words: Set<string>;
  private readonly byLength: string[][] = [];

  constructor(words: Iterable<string>) {
    this.words = new Set();
    for (const raw of words) {
      const w = normalizeWord(raw);
      if (w.length >= MIN_WORD_LETTERS && /^[a-z]+$/.test(w)) this.words.add(w);
    }
    for (const w of this.words) (this.byLength[w.length] ??= []).push(w);
  }

  get size() {
    return this.words.size;
  }

  has(word: string) {
    return this.words.has(normalizeWord(word));
  }

  findWords(letters: readonly string[], limit = 50): string[] {
    const available = letterCounts(letters);
    const hasQu = letters.includes("qu");
    const total = letters.reduce((n, l) => n + l.length, 0);
    const found: string[] = [];
    for (let len = Math.min(total, this.byLength.length - 1); len >= MIN_WORD_LETTERS && found.length < limit; len--) {
      for (const word of this.byLength[len] ?? []) {
        if (canBuild(word, available, hasQu, letters)) {
          found.push(word);
          if (found.length >= limit) break;
        }
      }
    }
    return found;
  }
}

/** Ghép được `word` từ các ô không? (q chỉ đi được trong "qu", u của ô "qu" không dùng riêng) */
function canBuild(word: string, available: Map<string, number>, hasQu: boolean, tiles: readonly string[]) {
  if (word.includes("q")) {
    if (!hasQu) return false;
    return tilesFor(word, tiles) !== null;
  }
  const need = new Map<string, number>();
  for (const ch of word) {
    const n = (need.get(ch) ?? 0) + 1;
    // "u" của ô qu không dùng được riêng lẻ
    const have = (available.get(ch) ?? 0) - (ch === "u" ? quCount(tiles) : 0);
    if (n > have) return false;
    need.set(ch, n);
  }
  return true;
}

const quCount = (tiles: readonly string[]) => tiles.filter((t) => t === "qu").length;

/** Chọn chỉ số các ô tạo thành `word` (theo thứ tự chữ), hoặc null. Dùng cho gợi ý và kiểm tra. */
export function tilesFor(word: string, tiles: readonly string[]): number[] | null {
  const used = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i < word.length; ) {
    const two = word.slice(i, i + 2);
    let idx = -1;
    if (two === "qu") idx = tiles.findIndex((t, k) => t === "qu" && !used.has(k));
    if (idx >= 0) {
      i += 2;
    } else {
      if (word[i] === "q") return null;
      idx = tiles.findIndex((t, k) => t === word[i] && !used.has(k));
      if (idx < 0) return null;
      i += 1;
    }
    used.add(idx);
    out.push(idx);
  }
  return out;
}

/** Tải từ điển mặc định (một lần cho cả phiên). */
let loading: Promise<SetDictionary> | null = null;
export function loadDictionary(url = "/games/word-quest/dictionary/words.txt"): Promise<SetDictionary> {
  loading ??= fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Không tải được từ điển (HTTP ${response.status})`);
      return new SetDictionary((await response.text()).split("\n"));
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
