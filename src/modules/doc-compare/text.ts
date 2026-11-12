/**
 * Chuẩn hoá và tách từ để so sánh: những khác biệt không làm đổi nội dung (khoảng trắng, kiểu dấu nháy,
 * gạch nối, cách mã hoá dấu tiếng Việt…) không được tính là thay đổi.
 */

export type CompareOptions = {
  /** Bỏ qua khác biệt chữ hoa / chữ thường */
  ignoreCase: boolean;
  /** Bỏ qua dấu câu (. , ; : ! ? …) */
  ignorePunctuation: boolean;
};

export const DEFAULT_OPTIONS: CompareOptions = { ignoreCase: false, ignorePunctuation: false };

/** Một "từ" khi so sánh: phần hiển thị (giữ nguyên chữ gốc) và khoá so sánh (đã chuẩn hoá). */
export type Token = {
  text: string;
  key: string;
  /** Token đầu tiên của một đoạn mới (khi so sánh nhiều đoạn gộp lại) */
  paragraphStart?: boolean;
};

/** Chuẩn hoá phần hiển thị: Unicode NFC, khoảng trắng, ký tự vô hình. */
export function normalizeDisplay(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[­​-‍⁠﻿]/g, "")
    .replace(/[   -   　\t\r\n\f\v]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

/** Khoá so sánh của một từ: thống nhất dấu nháy, gạch nối, dấu ba chấm… */
export function compareKey(word: string, options: CompareOptions): string {
  let key = word
    .normalize("NFC")
    .replace(/[“”„‟″«»]/g, '"')
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/…/g, "...");
  if (options.ignoreCase) key = key.toLocaleLowerCase("vi");
  if (options.ignorePunctuation) key = key.replace(/\p{P}/gu, "");
  return key;
}

/** Tách đoạn văn thành từ (theo khoảng trắng); dấu câu dính liền với từ. */
export function tokenize(text: string, options: CompareOptions): Token[] {
  const tokens: Token[] = [];
  for (const chunk of normalizeDisplay(text).split(" ")) {
    if (!chunk) continue;
    const key = compareKey(chunk, options);
    // Bỏ qua dấu câu: token chỉ gồm dấu câu được gắn vào từ trước, không tham gia so sánh.
    if (!key && tokens.length) {
      tokens[tokens.length - 1].text += ` ${chunk}`;
      continue;
    }
    tokens.push({ text: chunk, key });
  }
  return tokens;
}

/** Khoá so sánh của cả đoạn. */
export function paragraphKey(text: string, options: CompareOptions): string {
  return tokenize(text, options)
    .map((token) => token.key)
    .join(" ");
}

/** Độ giống nhau (hệ số Dice trên tập từ) trong khoảng 0–1. */
export function similarity(a: Token[] | string[], b: Token[] | string[]): number {
  const keysA = a.map((t) => (typeof t === "string" ? t : t.key));
  const keysB = b.map((t) => (typeof t === "string" ? t : t.key));
  if (keysA.length === 0 && keysB.length === 0) return 1;
  if (keysA.length === 0 || keysB.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const key of keysA) counts.set(key, (counts.get(key) ?? 0) + 1);
  let shared = 0;
  for (const key of keysB) {
    const n = counts.get(key) ?? 0;
    if (n > 0) {
      shared += 1;
      counts.set(key, n - 1);
    }
  }
  return (2 * shared) / (keysA.length + keysB.length);
}

/** Bỏ dấu tiếng Việt (để nhận ra lỗi chính tả / sửa dấu). */
export function stripDiacritics(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}
