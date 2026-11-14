// Treasure engine: gộp hiệu ứng của các vật phẩm đang trang bị (tối đa 3) thành một "loadout" để các engine khác dùng.
import { TREASURE_SLOTS } from "../config";
import { TREASURE_BY_ID } from "../data/treasures";
import type { Element, StatusId } from "../types";

export interface Loadout {
  attackPct: number;
  defense: number;
  maxHp: number;
  regen: number;
  critChance: number;
  letterBonuses: { letters: string; pct: number }[];
  longWord: { minLength: number; pct: number }[];
  resist: Set<StatusId>;
  gemChance: number;
  healOnWord: { minLength: number; pct: number }[];
  firstStrike: number;
  elementOnLetters: { letters: string; element: Element }[];
  hints: number;
  potionPower: number;
  lifeSteal: number;
  thorns: number;
}

export const emptyLoadout = (): Loadout => ({
  attackPct: 0, defense: 0, maxHp: 0, regen: 0, critChance: 0, letterBonuses: [], longWord: [], resist: new Set(), gemChance: 0,
  healOnWord: [], firstStrike: 0, elementOnLetters: [], hints: 0, potionPower: 0, lifeSteal: 0, thorns: 0,
});

/** Chỉ trang bị được vật phẩm đang sở hữu, không trùng, tối đa TREASURE_SLOTS. */
export function sanitizeEquipped(equipped: readonly (string | null)[], owned: readonly string[]): (string | null)[] {
  const out: (string | null)[] = [];
  for (const id of equipped.slice(0, TREASURE_SLOTS)) out.push(id && owned.includes(id) && TREASURE_BY_ID[id] && !out.includes(id) ? id : null);
  while (out.length < TREASURE_SLOTS) out.push(null);
  return out;
}

export function buildLoadout(equipped: readonly (string | null)[]): Loadout {
  const l = emptyLoadout();
  for (const id of equipped) {
    const treasure = id ? TREASURE_BY_ID[id] : undefined;
    if (!treasure) continue;
    for (const e of treasure.effects) {
      switch (e.type) {
        case "attackPct": l.attackPct += e.value; break;
        case "defense": l.defense += e.value; break;
        case "maxHp": l.maxHp += e.value; break;
        case "regen": l.regen += e.value; break;
        case "critChance": l.critChance += e.value; break;
        case "letterBonus": l.letterBonuses.push({ letters: e.letters, pct: e.pct }); break;
        case "longWordPct": l.longWord.push({ minLength: e.minLength, pct: e.pct }); break;
        case "resist": e.statuses.forEach((s) => l.resist.add(s)); break;
        case "gemChance": l.gemChance += e.value; break;
        case "healOnWord": l.healOnWord.push({ minLength: e.minLength, pct: e.pct }); break;
        case "firstStrike": l.firstStrike += e.pct; break;
        case "elementOnLetters": l.elementOnLetters.push({ letters: e.letters, element: e.element }); break;
        case "hints": l.hints += e.perBattle; break;
        case "potionPower": l.potionPower += e.pct; break;
        case "lifeSteal": l.lifeSteal += e.pct; break;
        case "thorns": l.thorns += e.pct; break;
      }
    }
  }
  return l;
}
