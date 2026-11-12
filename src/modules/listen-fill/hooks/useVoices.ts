"use client";

/**
 * Danh sách giọng đọc thật của trình duyệt (Web Speech API). Mỗi máy / trình duyệt có danh sách khác nhau
 * và thường nạp bất đồng bộ (sự kiện "voiceschanged"), nên đọc qua useSyncExternalStore.
 */
import { useSyncExternalStore } from "react";

const EMPTY: SpeechSynthesisVoice[] = [];
let cached: SpeechSynthesisVoice[] = EMPTY;

export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";

function read() {
  if (!speechSupported()) return EMPTY;
  const voices = window.speechSynthesis.getVoices();
  // Giữ nguyên tham chiếu nếu danh sách không đổi (yêu cầu của useSyncExternalStore).
  if (voices.length !== cached.length || voices.some((v, i) => v.voiceURI !== cached[i]?.voiceURI)) cached = voices;
  return cached;
}

function subscribe(callback: () => void) {
  if (!speechSupported()) return () => undefined;
  window.speechSynthesis.addEventListener("voiceschanged", callback);
  // Một số trình duyệt không bắn sự kiện: thử đọc lại sau một lúc.
  const timer = setTimeout(callback, 800);
  return () => {
    window.speechSynthesis.removeEventListener("voiceschanged", callback);
    clearTimeout(timer);
  };
}

export function useVoices(): SpeechSynthesisVoice[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Giọng phù hợp ngôn ngữ: ưu tiên tên đã chọn, rồi đúng locale, rồi cùng ngôn ngữ. */
export function voicesFor(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice[] {
  const lang = locale.slice(0, 2).toLowerCase();
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  return voices
    .filter((v) => norm(v.lang).startsWith(lang))
    .sort((a, b) => Number(norm(b.lang) === locale.toLowerCase()) - Number(norm(a.lang) === locale.toLowerCase()) || Number(b.localService) - Number(a.localService));
}

export function pickVoice(voices: SpeechSynthesisVoice[], locale: string, preferred?: string): SpeechSynthesisVoice | null {
  const candidates = voicesFor(voices, locale);
  return candidates.find((v) => v.name === preferred) ?? candidates[0] ?? null;
}
