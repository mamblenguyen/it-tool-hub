// Mô phỏng cân bằng (dùng trong balance.test.ts): một "người chơi trung bình" ghép từ 4–5 chữ, đi chiến dịch theo thứ tự,
// tự trang bị vật phẩm nhận được. Tính số lượt hạ quái, máu mất, cấp độ khi vào mỗi chương.
import { CHAPTERS_DATA } from "../data/campaign";
import { newSave, type SaveData } from "../storage/save-schema";
import type { BattleNode } from "../types";
import { calculateDamage, calculateEnemyHit } from "./damage-engine";
import { archetypeOf, makeEnemy } from "./enemy-engine";
import { applyBattleResult, heroStats, openTreasure } from "./progression-engine";
import { createRng } from "./rng";
import { buildLoadout } from "./treasure-engine";
import { makeTile } from "./word-engine";

const rng = createRng(1);
const TYPICAL_WORDS = [["r", "a", "t", "e"], ["s", "t", "a", "m", "p"]].map((w) => w.map((l) => makeTile(rng, l)));

export type NodeSim = { nodeId: string; kind: BattleNode["kind"]; heroLevel: number; enemyLevel: number; turnsToKill: number; damageTaken: number; heroHp: number; ratio: number };

export function simulateNode(save: SaveData, node: BattleNode): NodeSim {
  const e = node.enemy!;
  const enemy = makeEnemy(e.archetypeId, e.rank, e.level, node.specialRules);
  const stats = heroStats(save.player.level);
  const loadout = buildLoadout(save.inventory.equipped);
  const heroHp = stats.maxHp + loadout.maxHp;
  const perWord =
    TYPICAL_WORDS.map((tiles) =>
      calculateDamage({ tiles, letters: tiles.length, heroAttack: stats.attack, heroStatuses: [], loadout, enemy, isFirstWord: false, isRepeat: false, rules: node.specialRules, critRoll: 1 }).finalDamage,
    ).reduce((a, b) => a + b, 0) / TYPICAL_WORDS.length;
  const turnsToKill = Math.ceil(enemy.maxHp / perWord);
  // đòn trung bình của quái: trung bình các kỹ năng có sát thương trong vòng xoay (kỹ năng không gây sát thương tính 0)
  const a = archetypeOf(enemy);
  const rotation = (e.rank === "boss" ? a.bossPhases[1].behavior : e.rank === "elite" ? a.eliteBehavior : a.behavior).rotation.map((id) => a.skills.find((s) => s.id === id)!);
  const phaseMult = e.rank === "boss" ? 1.15 : 1;
  const avgHit =
    rotation.reduce((sum, s) => sum + (s.kind === "attack" || s.kind === "drain" || (s.kind === "tile" && s.power > 0) ? calculateEnemyHit({ attack: enemy.attack, power: s.power, phaseMultiplier: phaseMult, heroDefense: stats.defense + loadout.defense, heroStatuses: [], enemyStatuses: [] }) : 0), 0) /
    rotation.length;
  const damageTaken = Math.round(avgHit * (turnsToKill - 1) - loadout.regen * (turnsToKill - 1));
  return { nodeId: node.id, kind: node.kind, heroLevel: save.player.level, enemyLevel: e.level, turnsToKill, damageTaken: Math.max(0, damageTaken), heroHp, ratio: Math.max(0, damageTaken) / heroHp };
}

/** Đi hết chiến dịch (thắng mọi trận lần đầu), trả về mô phỏng từng trận. */
export function simulateCampaign() {
  let save = newSave();
  const out: NodeSim[] = [];
  for (const chapter of CHAPTERS_DATA) {
    for (const node of chapter.nodes) {
      if (node.kind === "treasure") {
        save = openTreasure(save, node.id).save;
        continue;
      }
      out.push(simulateNode(save, node));
      save = applyBattleResult(save, {
        won: true,
        enemy: node.enemy!,
        stats: { words: [], bestWord: null, bestDamage: 0, longestWord: null, gemsUsed: 0, damageDealt: 0, damageTaken: 0, potionsUsed: 0, crits: 0 },
        potionsLeft: save.inventory.potions,
        nodeId: node.id,
      }).save;
    }
  }
  return { nodes: out, finalLevel: save.player.level, save };
}
