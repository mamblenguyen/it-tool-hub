// Damage engine: tính sát thương của từ (người chơi → quái) và đòn đánh của quái (quái → người chơi). Thuần, có test riêng.
// Công thức và hệ số: config.ts (COMBAT) — giải thích ở docs/word-quest/GAME_RULES.md.
import { COMBAT } from "../config";
import { GEMS } from "../data/gems";
import type { Element, LetterTile, SpecialRule, StatusInstance } from "../types";
import type { Loadout } from "./treasure-engine";
import { tileValue } from "./word-engine";

export interface DamageInput {
  tiles: readonly LetterTile[];
  /** Số chữ cái của từ (ô "qu" tính 2) */
  letters: number;
  heroAttack: number;
  heroStatuses: readonly StatusInstance[];
  loadout: Loadout;
  enemy: { defense: number; resistances: readonly Element[]; weaknesses: readonly Element[]; statuses: readonly StatusInstance[] };
  isFirstWord: boolean;
  isRepeat: boolean;
  rules: readonly SpecialRule[];
  /** Số ngẫu nhiên [0, 1) để quyết định chí mạng (truyền vào để tính toán thuần, test được) */
  critRoll: number;
}

export interface DamageResult {
  word: string;
  wordPower: number;
  lengthMultiplier: number;
  rawDamage: number;
  bonusDamage: number;
  defenseReduction: number;
  finalDamage: number;
  critical: boolean;
  critChance: number;
  element: Element;
  elementMultiplier: number;
  appliedEffects: string[];
}

export const lengthMultiplier = (letters: number) => 1 + COMBAT.lengthPerLetter * Math.max(0, letters - 3) + COMBAT.lengthPerLongLetter * Math.max(0, letters - 6);

const has = (statuses: readonly StatusInstance[], id: string) => statuses.some((s) => s.id === id && s.turns > 0);
const potency = (statuses: readonly StatusInstance[], id: string, fallback: number) => statuses.find((s) => s.id === id && s.turns > 0)?.potency || fallback;

/** Hệ của từ: ngọc mạnh nhất trong từ, nếu không có thì theo vật phẩm (chữ cái), mặc định vật lý. */
export function wordElement(tiles: readonly LetterTile[], loadout: Loadout): Element {
  const gem = tiles.map((t) => t.gem).filter((g): g is NonNullable<typeof g> => !!g).sort((a, b) => GEMS[b].bonusValue - GEMS[a].bonusValue)[0];
  if (gem) return GEMS[gem].element;
  const word = tiles.map((t) => t.letter).join("");
  for (const rule of loadout.elementOnLetters) if ([...rule.letters].some((ch) => word.includes(ch))) return rule.element;
  return "physical";
}

export function calculateDamage(input: DamageInput): DamageResult {
  const { tiles, letters, loadout, enemy } = input;
  const word = tiles.map((t) => t.letter).join("");
  const effects: string[] = [];

  const wordPower = tiles.reduce((s, t) => s + tileValue(t), 0);
  const lengthMult = lengthMultiplier(letters);
  const rawDamage = wordPower * lengthMult * input.heroAttack * COMBAT.damageScale;

  let bonusPct = loadout.attackPct;
  if (loadout.attackPct) effects.push(`Vật phẩm +${Math.round(loadout.attackPct * 100)}%`);
  for (const rule of loadout.letterBonuses) {
    const count = [...word].filter((ch) => rule.letters.includes(ch)).length;
    if (count) {
      bonusPct += count * rule.pct;
      effects.push(`Chữ thưởng ×${count} +${Math.round(count * rule.pct * 100)}%`);
    }
  }
  for (const rule of loadout.longWord) {
    if (letters >= rule.minLength) {
      bonusPct += rule.pct;
      effects.push(`Từ dài +${Math.round(rule.pct * 100)}%`);
    }
  }
  if (input.rules.includes("longWordBonus") && letters >= 6) {
    bonusPct += 0.2;
    effects.push("Luật màn: từ dài +20%");
  }
  if (input.isFirstWord && loadout.firstStrike) {
    bonusPct += loadout.firstStrike;
    effects.push(`Đòn mở màn +${Math.round(loadout.firstStrike * 100)}%`);
  }
  if (tiles.some((t) => t.gem === "diamond")) {
    bonusPct += 0.5;
    effects.push("Diamond +50%");
  }
  if (has(input.heroStatuses, "powerUp")) {
    const p = potency(input.heroStatuses, "powerUp", COMBAT.powerUp);
    bonusPct += p;
    effects.push(`Cường hoá +${Math.round(p * 100)}%`);
  }
  if (has(input.heroStatuses, "powerDown")) {
    bonusPct -= COMBAT.powerDown;
    effects.push(`Suy giảm −${Math.round(COMBAT.powerDown * 100)}%`);
  }
  const bonusDamage = rawDamage * bonusPct;

  const element = wordElement(tiles, loadout);
  let elementMultiplier = 1;
  if (element !== "physical" || enemy.resistances.includes("physical") || enemy.weaknesses.includes("physical")) {
    if (enemy.weaknesses.includes(element)) elementMultiplier = COMBAT.weaknessMultiplier;
    else if (enemy.resistances.includes(element)) elementMultiplier = COMBAT.resistanceMultiplier;
  }
  if (elementMultiplier > 1) effects.push(`Đánh vào điểm yếu (${element}) ×${elementMultiplier}`);
  if (elementMultiplier < 1) effects.push(`Quái kháng ${element} ×${elementMultiplier}`);

  const critChance = Math.min(0.9, COMBAT.baseCritChance + loadout.critChance + (letters >= 7 ? COMBAT.longWordCritBonus : 0));
  const critical = input.critRoll < critChance;
  if (critical) effects.push(`Chí mạng ×${COMBAT.critMultiplier}`);

  let total = (rawDamage + bonusDamage) * (critical ? COMBAT.critMultiplier : 1) * elementMultiplier;
  if (input.isRepeat) {
    total *= COMBAT.echoPenalty;
    effects.push(`Từ đã dùng trong trận ×${COMBAT.echoPenalty}`);
  }
  if (has(enemy.statuses, "shield")) {
    total *= 1 - COMBAT.shieldReduction;
    effects.push(`Khiên của quái −${Math.round(COMBAT.shieldReduction * 100)}%`);
  }
  const defenseReduction = Math.max(0, enemy.defense) * COMBAT.defenseFactor;
  const finalDamage = Math.max(1, Math.round(total - defenseReduction));

  return {
    word,
    wordPower: Math.round(wordPower * 100) / 100,
    lengthMultiplier: Math.round(lengthMult * 100) / 100,
    rawDamage: Math.round(rawDamage * 10) / 10,
    bonusDamage: Math.round(bonusDamage * 10) / 10,
    defenseReduction: Math.round(defenseReduction * 10) / 10,
    finalDamage,
    critical,
    critChance,
    element,
    elementMultiplier,
    appliedEffects: effects,
  };
}

export interface EnemyHitInput {
  attack: number;
  power: number;
  phaseMultiplier: number;
  heroDefense: number;
  heroStatuses: readonly StatusInstance[];
  enemyStatuses: readonly StatusInstance[];
}

/** Sát thương một đòn của quái lên người chơi. */
export function calculateEnemyHit(input: EnemyHitInput): number {
  let dmg = input.attack * input.power * input.phaseMultiplier;
  if (has(input.enemyStatuses, "powerUp")) dmg *= 1 + potency(input.enemyStatuses, "powerUp", COMBAT.powerUp);
  if (has(input.enemyStatuses, "powerDown")) dmg *= 1 - COMBAT.powerDown;
  if (has(input.heroStatuses, "weakness")) dmg *= 1 + COMBAT.weaknessTaken;
  if (has(input.heroStatuses, "shield")) dmg *= 1 - COMBAT.shieldReduction;
  return Math.max(1, Math.round(dmg - input.heroDefense * COMBAT.heroDefenseFactor));
}
