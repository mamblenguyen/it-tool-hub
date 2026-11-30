export type Progress = { version: 1; unlocked: number; stars: Record<number, number>; best: Record<number, number>; lastLevel: number; sound: boolean; effects: boolean; vibration: boolean };
export const defaults = (): Progress => ({ version: 1, unlocked: 1, stars: {}, best: {}, lastLevel: 1, sound: true, effects: true, vibration: true });
export function parseProgress(raw: string | null): Progress {
  try { const value = JSON.parse(raw ?? ""); if (value?.version === 1 && Number.isInteger(value.unlocked)) return { ...defaults(), ...value }; } catch { /* recover corrupt storage */ }
  return defaults();
}
export const loadProgress = (userId: string) => typeof window === "undefined" ? defaults() : parseProgress(localStorage.getItem(`rolling-block:${userId}`));
export function saveProgress(userId: string, value: Progress) { try { localStorage.setItem(`rolling-block:${userId}`, JSON.stringify(value)); } catch { /* storage can be unavailable */ } }
