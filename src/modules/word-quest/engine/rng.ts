// Bộ sinh số ngẫu nhiên có seed (mulberry32): cùng seed → cùng kết quả, để trận đấu tái lập được và test được.

export type Rng = { state: number };

export function createRng(seed: number | string): Rng {
  let s = typeof seed === "number" ? seed >>> 0 : 0;
  if (typeof seed === "string") for (let i = 0; i < seed.length; i++) s = (Math.imul(31, s) + seed.charCodeAt(i)) >>> 0;
  return { state: s || 0x9e3779b9 };
}

/** Số trong [0, 1). Thay đổi `rng.state` (engine luôn làm việc trên bản sao của state). */
export function nextFloat(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const nextInt = (rng: Rng, max: number) => Math.floor(nextFloat(rng) * max);

export function pickWeighted<T extends string>(rng: Rng, weights: Record<T, number>): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = nextFloat(rng) * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r < 0) return key;
  }
  return entries[entries.length - 1][0];
}

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
