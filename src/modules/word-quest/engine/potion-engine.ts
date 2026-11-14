// Potion engine: kiểm tra và áp dụng bình thuốc. Dùng thuốc KHÔNG mất lượt, chỉ dùng được trong lượt người chơi.
import { COMBAT, POTION_HEAL } from "../config";
import type { Combatant, PotionId } from "../types";
import { applyStatus, cleanse } from "./status-engine";

export type PotionCheck = { ok: true } | { ok: false; reason: "none" | "fullHp" | "nothingToCleanse" };

export function canUsePotion(id: PotionId, owned: number, hero: Combatant, hasBadTiles: boolean): PotionCheck {
  if (owned <= 0) return { ok: false, reason: "none" };
  if (id === "health" && hero.hp >= hero.maxHp) return { ok: false, reason: "fullHp" };
  if (id === "purify" && !hasBadTiles && !hero.statuses.some((s) => ["poison", "burn", "freeze", "stun", "powerDown", "weakness"].includes(s.id))) {
    return { ok: false, reason: "nothingToCleanse" };
  }
  return { ok: true };
}

/** Tác động lên người chơi (Purify còn làm sạch bảng — battle-engine xử lý phần bảng). */
export function drinkPotion<T extends Combatant>(id: PotionId, hero: T, potionPower = 0): { hero: T; healed: number } {
  if (id === "health") {
    const healed = Math.min(hero.maxHp - hero.hp, Math.round(hero.maxHp * POTION_HEAL * (1 + potionPower)));
    return { hero: { ...hero, hp: hero.hp + healed }, healed };
  }
  if (id === "power") return { hero: applyStatus(hero, { id: "powerUp", turns: 3, potency: COMBAT.powerUp, source: "item", target: "hero" }).target, healed: 0 };
  return { hero: cleanse(hero), healed: 0 };
}
