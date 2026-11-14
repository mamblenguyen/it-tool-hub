// Gem engine: từ dài tạo ra ngọc trên ô mới; dùng ô có ngọc trong từ → hiệu ứng riêng của từng ngọc (data/gems.ts).
import { gemForLength } from "../data/gems";
import type { GemId, LetterTile, StatusInstance } from "../types";
import { nextFloat, type Rng } from "./rng";
import type { Loadout } from "./treasure-engine";

/** Ngọc sinh ra sau khi ghép một từ dài `letters` chữ (vật phẩm Gem Loupe cho cơ hội ở từ 4 chữ). */
export function gemsFromWord(rng: Rng, letters: number, loadout: Loadout): GemId[] {
  const gem = gemForLength(letters);
  if (gem) return [gem];
  if (letters === 4 && loadout.gemChance > 0 && nextFloat(rng) < loadout.gemChance) return ["amethyst"];
  return [];
}

/** Hiệu ứng khi dùng ngọc trong từ. Giá trị cộng thêm của ngọc đã tính trong damage-engine. */
export type GemEffect =
  | { kind: "healHero"; ratio: number }
  | { kind: "enemyStatus"; status: StatusInstance }
  | { kind: "heroStatus"; status: StatusInstance }
  | { kind: "cleanseHero" };

export function gemEffects(tiles: readonly LetterTile[], heroAttack: number): GemEffect[] {
  const out: GemEffect[] = [];
  const enemy = (id: StatusInstance["id"], turns: number, potency: number): GemEffect => ({ kind: "enemyStatus", status: { id, turns, potency, source: "hero", target: "enemy" } });
  const hero = (id: StatusInstance["id"], turns: number, potency: number): GemEffect => ({ kind: "heroStatus", status: { id, turns, potency, source: "hero", target: "hero" } });
  for (const tile of tiles) {
    switch (tile.gem) {
      case "amethyst": out.push({ kind: "healHero", ratio: 0.08 }); break;
      case "emerald": out.push(enemy("poison", 3, Math.max(3, Math.round(heroAttack * 0.4)))); break;
      case "garnet": out.push(enemy("burn", 2, Math.max(5, Math.round(heroAttack * 0.7)))); break;
      case "sapphire": out.push(enemy("freeze", 1, 0)); break;
      case "ruby": out.push(hero("powerUp", 3, 0.4)); break;
      case "crystal": out.push({ kind: "cleanseHero" }, enemy("stun", 1, 0)); break;
      case "diamond": out.push(hero("shield", 3, 0)); break;
      default: break;
    }
  }
  return out;
}
