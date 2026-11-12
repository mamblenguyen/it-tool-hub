/**
 * Tiến độ & XP của người chơi, lưu trong trình duyệt (localStorage) — riêng cho Listen & Fill.
 * Đọc bằng useSyncExternalStore để không lệch giữa server render và trình duyệt.
 */
import type { Summary } from "./scoring";

export type LessonProgress = { bestXp: number; bestAccuracy: number; plays: number; lastPlayed: string; completed: boolean };
export type HistoryEntry = { lessonId: string; title: string; mode: string; xp: number; accuracy: number; date: string; timeMs: number };
export type Progress = { xp: number; lessons: Record<string, LessonProgress>; history: HistoryEntry[]; days: string[]; languages: string[] };

const KEY = "listen-fill:progress:v1";
const EMPTY: Progress = { xp: 0, lessons: {}, history: [], days: [], languages: [] };
const listeners = new Set<() => void>();
let memory = "";

export function readProgressSnapshot(): string {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function subscribeProgress(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function parseProgress(raw: string): Progress {
  if (!raw) return EMPTY;
  try {
    const p = JSON.parse(raw) as Partial<Progress>;
    return { xp: Number(p.xp) || 0, lessons: p.lessons ?? {}, history: (p.history ?? []).slice(0, 50), days: p.days ?? [], languages: p.languages ?? [] };
  } catch {
    return EMPTY;
  }
}

/** Ghi kết quả một lượt chơi. Bài được tính "hoàn thành" khi đúng ≥ 60%. */
export function recordPlay(entry: { lessonId: string; title: string; mode: string; language: string; summary: Summary }) {
  const current = parseProgress(readProgressSnapshot());
  const previous = current.lessons[entry.lessonId];
  const today = new Date().toISOString().slice(0, 10);
  const next: Progress = {
    xp: current.xp + entry.summary.xp,
    lessons: {
      ...current.lessons,
      [entry.lessonId]: {
        bestXp: Math.max(previous?.bestXp ?? 0, entry.summary.xp),
        bestAccuracy: Math.max(previous?.bestAccuracy ?? 0, Math.round(entry.summary.accuracy)),
        plays: (previous?.plays ?? 0) + 1,
        lastPlayed: new Date().toISOString(),
        completed: (previous?.completed ?? false) || entry.summary.accuracy >= 60,
      },
    },
    history: [{ lessonId: entry.lessonId, title: entry.title, mode: entry.mode, xp: entry.summary.xp, accuracy: Math.round(entry.summary.accuracy), date: new Date().toISOString(), timeMs: entry.summary.timeMs }, ...current.history].slice(0, 50),
    days: [...new Set([today, ...current.days])].slice(0, 400),
    languages: [...new Set([...current.languages, entry.language])],
  };
  memory = JSON.stringify(next);
  try {
    window.localStorage.setItem(KEY, memory);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ nhớ trong phiên hiện tại.
  }
  listeners.forEach((listener) => listener());
}

/** Số ngày học liên tiếp tính đến hôm nay (hoặc hôm qua). */
export function dayStreak(days: string[]): number {
  const set = new Set(days);
  const date = new Date();
  if (!set.has(date.toISOString().slice(0, 10))) date.setUTCDate(date.getUTCDate() - 1);
  let streak = 0;
  while (set.has(date.toISOString().slice(0, 10))) {
    streak += 1;
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return streak;
}

export type Achievement = { id: string; title: string; description: string; unlocked: boolean };

export function achievements(progress: Progress): Achievement[] {
  const completed = Object.values(progress.lessons).filter((l) => l.completed).length;
  const perfect = Object.values(progress.lessons).some((l) => l.bestAccuracy === 100);
  return [
    { id: "first", title: "Bài đầu tiên", description: "Hoàn thành 1 bài nghe", unlocked: completed >= 1 },
    { id: "ten", title: "Chăm chỉ", description: "Hoàn thành 10 bài", unlocked: completed >= 10 },
    { id: "perfect", title: "Tai thính", description: "Đúng 100% một bài", unlocked: perfect },
    { id: "polyglot", title: "Đa ngôn ngữ", description: "Học 3 ngôn ngữ khác nhau", unlocked: progress.languages.length >= 3 },
    { id: "streak", title: "Bền bỉ", description: "Học 7 ngày liên tiếp", unlocked: dayStreak(progress.days) >= 7 },
    { id: "xp", title: "1.000 XP", description: "Tích luỹ 1.000 XP", unlocked: progress.xp >= 1000 },
  ];
}
