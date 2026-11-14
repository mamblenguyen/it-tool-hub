import { describe, expect, it } from "vitest";
import { COMBAT } from "../config";
import type { LetterTile, StatusInstance } from "../types";
import { calculateDamage, calculateEnemyHit, lengthMultiplier, type DamageInput } from "./damage-engine";
import { createRng } from "./rng";
import { buildLoadout, emptyLoadout } from "./treasure-engine";
import { makeTile } from "./word-engine";

const tiles = (word: string, gems: Record<number, LetterTile["gem"]> = {}): LetterTile[] => {
  const rng = createRng(1);
  return word.split("").map((l, i) => ({ ...makeTile(rng, l), gem: gems[i] ?? null }));
};
const enemy = { defense: 0, resistances: [], weaknesses: [], statuses: [] as StatusInstance[] };
const input = (over: Partial<DamageInput> = {}): DamageInput => ({
  tiles: tiles("cat"), letters: 3, heroAttack: 10, heroStatuses: [], loadout: emptyLoadout(), enemy, isFirstWord: false, isRepeat: false, rules: [], critRoll: 0.99, ...over,
});

describe("damage engine", () => {
  it("scales with word length (longer words grow faster than linearly)", () => {
    expect(lengthMultiplier(3)).toBe(1);
    expect(lengthMultiplier(6)).toBeCloseTo(2.05);
    expect(lengthMultiplier(8)).toBeCloseTo(3.25);
    const three = calculateDamage(input({ tiles: tiles("tea"), letters: 3 })).finalDamage;
    const six = calculateDamage(input({ tiles: tiles("garden"), letters: 6 })).finalDamage;
    expect(six).toBeGreaterThan(three * 3);
  });

  it("uses each tile's value (rare letters hit harder than common ones)", () => {
    const common = calculateDamage(input({ tiles: tiles("tea") }));
    const rare = calculateDamage(input({ tiles: tiles("zax") }));
    expect(common.wordPower).toBe(3);
    expect(rare.wordPower).toBe(5.5);
    expect(rare.finalDamage).toBeGreaterThan(common.finalDamage);
  });

  it("returns raw, bonus, defense reduction and final damage separately", () => {
    const r = calculateDamage(input({ tiles: tiles("tea"), heroAttack: 10 }));
    expect(r.rawDamage).toBeCloseTo(3 * 1 * 10 * COMBAT.damageScale);
    expect(r.bonusDamage).toBe(0);
    expect(r.finalDamage).toBe(Math.round(r.rawDamage));
  });

  it("applies the attack stat and treasure attack bonus", () => {
    const base = calculateDamage(input({ tiles: tiles("tea") }));
    const doubled = calculateDamage(input({ tiles: tiles("tea"), heroAttack: 20 }));
    expect(doubled.rawDamage).toBeCloseTo(base.rawDamage * 2);
    expect(doubled.finalDamage).toBe(Math.round(base.rawDamage * 2));
    const quill = calculateDamage(input({ tiles: tiles("tea"), loadout: buildLoadout(["oak-quill", null, null]) }));
    expect(Math.abs(quill.bonusDamage - quill.rawDamage * 0.1)).toBeLessThanOrEqual(0.06); // hiển thị làm tròn 0,1
  });

  it("subtracts enemy defense but always deals at least 1", () => {
    const plain = calculateDamage(input()).finalDamage;
    const armored = calculateDamage(input({ enemy: { ...enemy, defense: 5 } }));
    expect(armored.defenseReduction).toBe(5 * COMBAT.defenseFactor);
    expect(armored.finalDamage).toBe(plain - 3);
    expect(calculateDamage(input({ enemy: { ...enemy, defense: 999 } })).finalDamage).toBe(1);
  });

  it("adds gem value to the tile and takes the gem's element", () => {
    const plain = calculateDamage(input({ tiles: tiles("cat") }));
    const gem = calculateDamage(input({ tiles: tiles("cat", { 1: "garnet" }) }));
    expect(gem.wordPower).toBe(plain.wordPower + 1.25);
    expect(gem.element).toBe("fire");
  });

  it("critical hits multiply damage; long words crit more often", () => {
    const normal = calculateDamage(input({ critRoll: 0.99 }));
    const crit = calculateDamage(input({ critRoll: 0 }));
    expect(crit.critical).toBe(true);
    expect(crit.finalDamage).toBe(Math.round(normal.rawDamage * COMBAT.critMultiplier));
    expect(calculateDamage(input({ letters: 7, tiles: tiles("gardens") })).critChance).toBeCloseTo(COMBAT.baseCritChance + COMBAT.longWordCritBonus);
  });

  it("elements: weakness ×1.5, resistance ×0.5", () => {
    const fire = tiles("cat", { 0: "garnet" });
    const neutral = calculateDamage(input({ tiles: fire })).rawDamage; // không thưởng, không phòng thủ: cuối = làm tròn(thô × hệ số)
    const weak = calculateDamage(input({ tiles: fire, enemy: { ...enemy, weaknesses: ["fire"] } }));
    expect(weak.elementMultiplier).toBe(1.5);
    expect(Math.abs(weak.finalDamage - neutral * 1.5)).toBeLessThanOrEqual(0.5);
    const resist = calculateDamage(input({ tiles: fire, enemy: { ...enemy, resistances: ["fire"] } }));
    expect(resist.elementMultiplier).toBe(0.5);
    expect(Math.abs(resist.finalDamage - neutral * 0.5)).toBeLessThanOrEqual(0.5);
  });

  it("halves a word repeated in the same battle and respects enemy shield", () => {
    const base = calculateDamage(input({ tiles: tiles("garden"), letters: 6 })).finalDamage;
    expect(calculateDamage(input({ tiles: tiles("garden"), letters: 6, isRepeat: true })).finalDamage).toBe(Math.round(base * 0.5));
    const shield: StatusInstance = { id: "shield", turns: 2, potency: 0, source: "enemy", target: "enemy" };
    expect(calculateDamage(input({ tiles: tiles("garden"), letters: 6, enemy: { ...enemy, statuses: [shield] } })).finalDamage).toBe(Math.round(base * 0.6));
  });

  it("enemy hits: defense, weakness and shield on the hero", () => {
    const base = { attack: 10, power: 1, phaseMultiplier: 1, heroDefense: 0, heroStatuses: [] as StatusInstance[], enemyStatuses: [] as StatusInstance[] };
    expect(calculateEnemyHit(base)).toBe(10);
    expect(calculateEnemyHit({ ...base, heroDefense: 4 })).toBe(8);
    expect(calculateEnemyHit({ ...base, heroStatuses: [{ id: "weakness", turns: 2, potency: 0, source: "enemy", target: "hero" }] })).toBe(13);
    expect(calculateEnemyHit({ ...base, heroStatuses: [{ id: "shield", turns: 2, potency: 0, source: "hero", target: "hero" }] })).toBe(6);
  });
});
