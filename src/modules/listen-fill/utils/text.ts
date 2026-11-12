/**
 * Xử lý chữ đa ngôn ngữ: tách câu / tách từ (Intl.Segmenter — tiếng Nhật, tiếng Trung không có dấu cách),
 * chuẩn hoá đáp án, so sánh từng từ để hiển thị phản hồi.
 */
import type { LanguageCode } from "../types/lesson";

/** Ngôn ngữ viết liền không dấu cách giữa các từ. */
export const NO_SPACE_LANGUAGES = new Set<LanguageCode>(["ja", "zh"]);

export type Segment = { text: string; index: number; isWord: boolean };

const segmenterCache = new Map<string, Intl.Segmenter>();
function segmenter(locale: string, granularity: "word" | "sentence"): Intl.Segmenter | null {
  if (typeof Intl === "undefined" || !("Segmenter" in Intl)) return null;
  const key = `${locale}|${granularity}`;
  if (!segmenterCache.has(key)) segmenterCache.set(key, new Intl.Segmenter(locale, { granularity }));
  return segmenterCache.get(key)!;
}

/** Tách thành các đoạn (từ / khoảng trắng / dấu câu) giữ nguyên vị trí trong chuỗi gốc. */
export function segmentWords(text: string, locale: string): Segment[] {
  const seg = segmenter(locale, "word");
  if (seg) return Array.from(seg.segment(text), (s) => ({ text: s.segment, index: s.index, isWord: !!s.isWordLike }));
  // Dự phòng khi trình duyệt không có Intl.Segmenter.
  const out: Segment[] = [];
  const noSpace = /^(ja|zh)/.test(locale);
  const re = noSpace ? /[\p{L}\p{N}]|[^\p{L}\p{N}]+/gu : /[\p{L}\p{N}'’-]+|[^\p{L}\p{N}'’-]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ text: m[0], index: m.index, isWord: /[\p{L}\p{N}]/u.test(m[0]) });
  return out;
}

export function splitSentences(text: string, locale: string): string[] {
  const seg = segmenter(locale, "sentence");
  const parts = seg ? Array.from(seg.segment(text), (s) => s.segment) : text.split(/(?<=[.!?。！？])\s*/u);
  return parts.map((s) => s.trim()).filter(Boolean);
}

export type NormalizeOptions = { language: LanguageCode; caseSensitive?: boolean; strictPunctuation?: boolean };

/**
 * Chuẩn hoá để so đáp án: NFKC (chữ toàn khổ ↔ nửa khổ), dấu nháy thống nhất, khoảng trắng gọn,
 * không phân biệt hoa/thường và bỏ dấu câu (trừ khi câu hỏi yêu cầu). Không bỏ dấu thanh / dấu phụ của chữ.
 */
export function normalizeAnswer(text: string, options: NormalizeOptions): string {
  let s = text.normalize("NFKC").replace(/[‘’‛`´]/g, "'").replace(/[“”„‟]/g, '"').replace(/[‐‑‒–—―]/g, "-");
  if (!options.strictPunctuation) {
    // Bỏ dấu câu, nhưng giữ dấu nháy trong từ (don't, o'clock), gạch nối trong từ (check-in), dấu % và số thập phân.
    s = s
      .replace(/(\p{L})'(\p{L})/gu, "$1\u0001$2")
      .replace(/(\p{L}|\p{N})-(\p{L}|\p{N})/gu, "$1\u0002$2")
      .replace(/(\p{N})[.,](\p{N})/gu, "$1\u0003$2")
      .replace(/[^\P{P}%]/gu, " ")
      .replace(/\u0001/g, "'")
      .replace(/\u0002/g, "-")
      .replace(/\u0003/g, ".");
  }
  if (!options.caseSensitive) s = s.toLocaleLowerCase();
  s = s.replace(/\s+/g, " ").trim();
  if (NO_SPACE_LANGUAGES.has(options.language)) s = s.replace(/\s+/g, "");
  return s;
}

export function isAcceptedAnswer(input: string, accepted: string[], options: NormalizeOptions): boolean {
  const value = normalizeAnswer(input, options);
  if (!value) return false;
  return accepted.some((answer) => normalizeAnswer(answer, options) === value);
}

export type DiffToken = { text: string; status: "correct" | "missing" | "extra" };

/** Đơn vị so sánh: từ (ngôn ngữ có dấu cách) hoặc từng chữ (tiếng Nhật, tiếng Trung). */
function units(text: string, options: NormalizeOptions): string[] {
  const normalized = normalizeAnswer(text, options);
  if (NO_SPACE_LANGUAGES.has(options.language)) return Array.from(normalized);
  return normalized.split(" ").filter(Boolean);
}

/**
 * So câu người chơi gõ với câu đúng (để hiển thị phản hồi: từ nào đúng, thiếu, thừa) — KHÔNG dùng để chấm đúng/sai.
 */
export function diffAnswer(input: string, expected: string, options: NormalizeOptions): { tokens: DiffToken[]; matched: number; total: number } {
  const a = units(input, options);
  const b = units(expected, options);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      tokens.push({ text: b[j], status: "correct" });
      i += 1;
      j += 1;
    } else if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) {
      tokens.push({ text: b[j], status: "missing" });
      j += 1;
    } else {
      tokens.push({ text: a[i], status: "extra" });
      i += 1;
    }
  }
  return { tokens, matched: dp[0][0], total: b.length };
}
