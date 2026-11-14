// Enemy engine: tạo quái theo cấp / hạng, AI có tính quyết định (cùng trạng thái → cùng hành động), phase của boss.
import { ENEMY_SCALING, RANK, enemyExp, enemyGold } from "../config";
import { ENEMY_BY_ID } from "../data/enemies";
import type { Behavior, BossPhase, Combatant, Condition, EnemyArchetype, EnemyInstance, EnemyRank, Skill, SpecialRule } from "../types";
import { hasStatus } from "./status-engine";

const RANK_LABEL: Record<EnemyRank, string> = { normal: "", elite: "Elite ", boss: "Boss " };

export function enemyStats(archetype: EnemyArchetype, rank: EnemyRank, level: number) {
  const r = RANK[rank];
  const L = Math.max(1, level) - 1;
  return {
    maxHp: Math.round(archetype.base.hp * (1 + ENEMY_SCALING.hpPerLevel * L) * r.hp),
    attack: Math.round(archetype.base.attack * (1 + ENEMY_SCALING.attackPerLevel * L) * r.attack * 10) / 10,
    defense: Math.round((archetype.base.defense + ENEMY_SCALING.defensePerLevel * L + r.defense) * 10) / 10,
  };
}

export function makeEnemy(archetypeId: string, rank: EnemyRank, level: number, rules: readonly SpecialRule[] = []): EnemyInstance {
  const a = ENEMY_BY_ID[archetypeId];
  if (!a) throw new Error(`Unknown enemy: ${archetypeId}`);
  const s = enemyStats(a, rank, level);
  const attack = rules.includes("enemyFury") ? Math.round(s.attack * 1.2 * 10) / 10 : s.attack;
  const statuses = rules.includes("enemyRegen") ? [{ id: "regen" as const, turns: 99, potency: Math.max(2, Math.round(s.maxHp * 0.03)), source: "enemy" as const, target: "enemy" as const }] : [];
  return {
    id: `${archetypeId}-${rank}-${level}`,
    archetypeId,
    name: `${RANK_LABEL[rank]}${a.name}`,
    rank,
    level,
    maxHp: s.maxHp,
    hp: s.maxHp,
    health: s.maxHp,
    maxHealth: s.maxHp,
    attack,
    defense: s.defense,
    statuses,
    behavior: a.behaviorName,
    skills: a.skills.map((k) => k.id),
    resistances: a.resistances,
    weaknesses: a.weaknesses,
    statusImmunities: a.statusImmunities,
    statusEffects: [],
    rewards: [`${enemyExp(level, rank)} EXP`, `${enemyGold(level, rank)} gold`],
    assetId: a.assetId,
    phaseIndex: 0,
    cooldowns: {},
    actionCount: 0,
  };
}

export const archetypeOf = (enemy: EnemyInstance) => ENEMY_BY_ID[enemy.archetypeId];
export const skillOf = (enemy: EnemyInstance, id: string): Skill => {
  const skill = archetypeOf(enemy).skills.find((s) => s.id === id);
  if (!skill) throw new Error(`Unknown skill ${id} for ${enemy.archetypeId}`);
  return skill;
};

export function currentPhase(enemy: EnemyInstance): BossPhase | null {
  return enemy.rank === "boss" ? archetypeOf(enemy).bossPhases[enemy.phaseIndex] ?? null : null;
}

export function behaviorOf(enemy: EnemyInstance): Behavior {
  const a = archetypeOf(enemy);
  if (enemy.rank === "boss") return currentPhase(enemy)?.behavior ?? a.behavior;
  return enemy.rank === "elite" ? a.eliteBehavior : a.behavior;
}

/** Boss chuyển phase khi máu xuống dưới ngưỡng. Trả về phase mới (nếu vừa đổi) để battle engine dùng kỹ năng onEnter. */
export function updatePhase(enemy: EnemyInstance): { enemy: EnemyInstance; entered: BossPhase | null } {
  if (enemy.rank !== "boss" || enemy.hp <= 0) return { enemy, entered: null };
  const phases = archetypeOf(enemy).bossPhases;
  const ratio = enemy.hp / enemy.maxHp;
  let index = enemy.phaseIndex;
  while (index + 1 < phases.length && ratio <= phases[index + 1].hpBelow) index += 1;
  if (index === enemy.phaseIndex) return { enemy, entered: null };
  const prev = phases[enemy.phaseIndex];
  const next = phases[index];
  return {
    enemy: { ...enemy, phaseIndex: index, defense: Math.max(0, enemy.defense - prev.defenseBonus + next.defenseBonus), cooldowns: {} },
    entered: next,
  };
}

export type AiContext = { turn: number; hero: Combatant };

function matches(c: Condition, enemy: EnemyInstance, ctx: AiContext): boolean {
  switch (c.type) {
    case "always": return true;
    case "hpBelow": return enemy.hp / enemy.maxHp <= c.ratio;
    case "turnEvery": return ctx.turn % c.every === (c.offset ?? 0) % c.every;
    case "heroHasNo": return !hasStatus(ctx.hero, c.status);
    case "selfHasNo": return !hasStatus(enemy, c.status);
    case "heroHpAbove": return ctx.hero.hp / ctx.hero.maxHp > c.ratio;
  }
}

/**
 * Chọn kỹ năng: luật ưu tiên đầu tiên khớp (và hết cooldown), nếu không thì kỹ năng kế tiếp trong vòng xoay.
 * Không dùng số ngẫu nhiên → cùng trạng thái luôn ra cùng hành động (test được).
 */
export function chooseSkill(enemy: EnemyInstance, ctx: AiContext): Skill {
  const behavior = behaviorOf(enemy);
  for (const rule of behavior.rules) {
    if ((enemy.cooldowns[rule.use] ?? 0) > 0) continue;
    if (matches(rule.when, enemy, ctx)) return skillOf(enemy, rule.use);
  }
  return skillOf(enemy, behavior.rotation[enemy.actionCount % behavior.rotation.length]);
}

/** Sau khi quái hành động: tăng bộ đếm, đặt cooldown cho kỹ năng vừa dùng, giảm cooldown khác. */
export function afterAction(enemy: EnemyInstance, used: Skill): EnemyInstance {
  const rule = behaviorOf(enemy).rules.find((r) => r.use === used.id);
  const cooldowns: Record<string, number> = {};
  for (const [k, v] of Object.entries(enemy.cooldowns)) if (v > 1) cooldowns[k] = v - 1;
  if (rule?.cooldown) cooldowns[used.id] = rule.cooldown;
  return { ...enemy, cooldowns, actionCount: enemy.actionCount + 1 };
}
