"use client";

// Từ điển riêng của người dùng: lưu trong trình duyệt (localStorage), dùng chung cho Đọc văn bản và Nhận dạng giọng nói.
// Xuất/nhập file JSON để chia sẻ cho đồng nghiệp.

import { useMemo, useSyncExternalStore } from "react";
import { buildLexicon, type CustomEntry } from "./lexicon";

const KEY = "voice-lexicon-v1";
const EVENT = "voice-lexicon-change";
const EMPTY: CustomEntry[] = [];

let cachedRaw: string | null = null;
let cachedValue: CustomEntry[] = EMPTY;

function sanitize(value: unknown): CustomEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((e): e is CustomEntry => !!e && typeof e === "object" && typeof (e as CustomEntry).word === "string" && typeof (e as CustomEntry).say === "string")
    .map((e) => ({ word: e.word.trim().slice(0, 80), say: e.say.trim().slice(0, 200), heard: typeof e.heard === "string" ? e.heard.trim().slice(0, 300) : undefined }))
    .filter((e) => e.word && e.say);
}

function read(): CustomEntry[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cachedValue; // useSyncExternalStore needs a stable snapshot
  cachedRaw = raw;
  try {
    cachedValue = raw ? sanitize(JSON.parse(raw)) : EMPTY;
  } catch {
    cachedValue = EMPTY;
  }
  return cachedValue;
}

function write(entries: CustomEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    throw new Error("Trình duyệt không cho lưu dữ liệu (chế độ ẩn danh?). Từ điển sẽ không được giữ lại.");
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function useLexicon() {
  const custom = useSyncExternalStore(subscribe, read, () => EMPTY);
  const lexicon = useMemo(() => buildLexicon(custom), [custom]);
  return {
    custom,
    lexicon,
    /** Thêm mới, hoặc sửa nếu đã có từ này */
    save(entry: CustomEntry, replacing?: string) {
      const rest = read().filter((e) => !same(e.word, entry.word) && !(replacing && same(e.word, replacing)));
      write([entry, ...rest]);
    },
    remove(word: string) {
      write(read().filter((e) => !same(e.word, word)));
    },
    exportJson() {
      return JSON.stringify(read(), null, 2);
    },
    /** Gộp file JSON vào từ điển hiện có; trả về số từ đã nhập */
    importJson(text: string) {
      const incoming = sanitize(JSON.parse(text));
      const rest = read().filter((e) => !incoming.some((i) => same(i.word, e.word)));
      write([...incoming, ...rest]);
      return incoming.length;
    },
  };
}
