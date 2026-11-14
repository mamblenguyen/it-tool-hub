// Progression engine: chỉ số theo cấp, EXP / lên cấp, phần thưởng sau trận (không lặp phần thưởng), rương, trang bị,
// cửa hàng, thành tích, sổ từ vựng. Mọi hàm nhận bản lưu và trả bản lưu MỚI (không sửa đầu vào).
import { HERO, MAX_POTIONS, POTIONS, REPLAY_REWARD_FACTOR, TREASURE_SLOTS, enemyExp, enemyGold, expToNext } from "../config";
import { ACHIEVEMENTS } from "../data/achievements";
import { BOSS_TITLE, CHAPTER_BY_ID, NODE_BY_ID } from "../data/campaign";
import { SHOP_TREASURES, TREASURE_BY_ID } from "../data/treasures";
import type { SaveData } from "../storage/save-schema";
import type { EnemyRank, PotionId } from "../types";
import type { BattleStats } from "./battle-engine";
import { isChapterCompleted, isNodeCleared, isNodeUnlocked } from "./campaign-engine";
import { sanitizeEquipped } from "./treasure-engine";

export function heroStats(level: number) {
  const L = Math.min(HERO.maxLevel, Math.max(1, level)) - 1;
  return {
    maxHp: HERO.base.hp + HERO.perLevel.hp * L,
    attack: HERO.base.attack + HERO.perLevel.attack * L,
    defense: Math.round((HERO.base.defense + HERO.perLevel.defense * L) * 10) / 10,
  };
}

export type LevelUp = { from: number; to: number; potions: Partial<Record<PotionId, number>> };

/** Cộng EXP; lên nhiều cấp một lúc được. Mỗi cấp +1 Health Potion, mỗi 5 cấp thêm +1 Power và +1 Purify. */
export function grantExp(save: SaveData, amount: number): { save: SaveData; levelUp: LevelUp | null } {
  let { level, exp } = save.player;
  const from = level;
  exp += Math.max(0, Math.round(amount));
  const gained: Partial<Record<PotionId, number>> = {};
  while (level < HERO.maxLevel && exp >= expToNext(level)) {
    exp -= expToNext(level);
    level += 1;
    gained.health = (gained.health ?? 0) + 1;
    if (level % 5 === 0) {
      gained.power = (gained.power ?? 0) + 1;
      gained.purify = (gained.purify ?? 0) + 1;
    }
  }
  if (level >= HERO.maxLevel) exp = 0;
  let next: SaveData = { ...save, player: { ...save.player, level, exp } };
  next = addPotions(next, gained);
  return { save: next, levelUp: level > from ? { from, to: level, potions: gained } : null };
}

export function addPotions(save: SaveData, add: Partial<Record<PotionId, number>>): SaveData {
  const potions = { ...save.inventory.potions };
  for (const [id, n] of Object.entries(add) as [PotionId, number][]) potions[id] = Math.min(MAX_POTIONS, potions[id] + Math.max(0, n ?? 0));
  return { ...save, inventory: { ...save.inventory, potions } };
}

export function addTreasures(save: SaveData, ids: readonly string[]): { save: SaveData; added: string[] } {
  const added = ids.filter((id) => TREASURE_BY_ID[id] && !save.inventory.treasures.includes(id));
  if (!added.length) return { save, added };
  const treasures = [...save.inventory.treasures, ...added];
  // tự trang bị vào ô trống
  const equipped = [...save.inventory.equipped];
  for (const id of added) {
    const slot = equipped.indexOf(null);
    if (slot >= 0) equipped[slot] = id;
  }
  return { save: { ...save, inventory: { ...save.inventory, treasures, equipped: sanitizeEquipped(equipped, treasures) } }, added };
}

/** Trang bị / tháo vật phẩm (ô 0..2). Vật phẩm đã ở ô khác thì đổi chỗ. */
export function equip(save: SaveData, slot: number, treasureId: string | null): SaveData {
  if (slot < 0 || slot >= TREASURE_SLOTS) return save;
  if (treasureId && !save.inventory.treasures.includes(treasureId)) return save;
  const equipped = [...save.inventory.equipped];
  const existing = treasureId ? equipped.indexOf(treasureId) : -1;
  if (existing >= 0) equipped[existing] = equipped[slot];
  equipped[slot] = treasureId;
  return { ...save, inventory: { ...save.inventory, equipped: sanitizeEquipped(equipped, save.inventory.treasures) } };
}

export function buyPotion(save: SaveData, id: PotionId): { save: SaveData; ok: boolean; reason?: string } {
  const price = POTIONS[id].price;
  if (save.player.gold < price) return { save, ok: false, reason: "Không đủ vàng" };
  if (save.inventory.potions[id] >= MAX_POTIONS) return { save, ok: false, reason: `Tối đa ${MAX_POTIONS} bình` };
  const next = addPotions({ ...save, player: { ...save.player, gold: save.player.gold - price } }, { [id]: 1 });
  return { save: next, ok: true };
}

export function buyTreasure(save: SaveData, id: string): { save: SaveData; ok: boolean; reason?: string } {
  const offer = SHOP_TREASURES.find((o) => o.id === id);
  if (!offer) return { save, ok: false, reason: "Không bán món này" };
  if (save.inventory.treasures.includes(id)) return { save, ok: false, reason: "Đã sở hữu" };
  if (!save.campaign.claimed.includes(`chapter:ch-${String(offer.requiresChapter).padStart(2, "0")}`)) return { save, ok: false, reason: `Mở bán sau chương ${offer.requiresChapter}` };
  if (save.player.gold < offer.price) return { save, ok: false, reason: "Không đủ vàng" };
  return { save: addTreasures({ ...save, player: { ...save.player, gold: save.player.gold - offer.price } }, [id]).save, ok: true };
}

/* ------------------------------- Sổ từ vựng ------------------------------- */

export function recordWords(save: SaveData, words: readonly string[], damageByWord: Record<string, number> = {}): SaveData {
  const now = new Date().toISOString();
  const book = { ...save.learning.words };
  for (const w of words) {
    const prev = book[w];
    book[w] = { count: (prev?.count ?? 0) + 1, first: prev?.first ?? now, last: now, best: Math.max(prev?.best ?? 0, damageByWord[w] ?? 0) };
  }
  // giữ sổ gọn: tối đa 5000 từ, bỏ các từ cũ nhất
  const entries = Object.entries(book);
  const trimmed = entries.length > 5000 ? Object.fromEntries(entries.sort((a, b) => b[1].last.localeCompare(a[1].last)).slice(0, 5000)) : book;
  return { ...save, learning: { ...save.learning, words: trimmed } };
}

export function markWord(save: SaveData, word: string, as: "unknown" | "mastered" | "none"): SaveData {
  const unknown = save.learning.unknown.filter((w) => w !== word);
  const mastered = save.learning.mastered.filter((w) => w !== word);
  if (as === "unknown") unknown.unshift(word);
  if (as === "mastered") mastered.unshift(word);
  return { ...save, learning: { ...save.learning, unknown: unknown.slice(0, 2000), mastered: mastered.slice(0, 5000) } };
}

/* ------------------------------- Thành tích ------------------------------- */

export function checkAchievements(save: SaveData): { save: SaveData; unlocked: string[] } {
  const now = new Date().toISOString();
  const unlocked = ACHIEVEMENTS.filter((a) => !save.achievements[a.id] && a.check(save)).map((a) => a.id);
  if (!unlocked.length) return { save, unlocked };
  return { save: { ...save, achievements: { ...save.achievements, ...Object.fromEntries(unlocked.map((id) => [id, now])) } }, unlocked };
}

/* ------------------------------- Kết quả trận ------------------------------- */

export interface BattleReport {
  won: boolean;
  exp: number;
  gold: number;
  treasures: string[];
  potions: Partial<Record<PotionId, number>>;
  levelUp: LevelUp | null;
  chapterCompleted: string | null;
  firstClear: boolean;
  achievements: string[];
}

export interface BattleResultInput {
  won: boolean;
  enemy: { archetypeId: string; rank: EnemyRank; level: number };
  stats: BattleStats;
  /** Bình thuốc còn lại sau trận (đã trừ bình đã dùng) */
  potionsLeft: Record<PotionId, number>;
  /** Trận chiến dịch: id trận. Chế độ khác: không có */
  nodeId?: string;
  /** Hệ số thưởng của chế độ chơi (Arena 0.6, Endless theo đợt...) */
  rewardFactor?: number;
  damageByWord?: Record<string, number>;
}

/**
 * Áp kết quả trận vào bản lưu. Thắng trận chiến dịch lần đầu: thưởng đầy đủ + vật phẩm, đánh dấu đã nhận (khoá
 * "node:<id>"); đánh lại: thưởng giảm, không vật phẩm. Hoàn thành chương: thưởng chương đúng một lần ("chapter:<id>").
 */
export function applyBattleResult(save: SaveData, input: BattleResultInput): { save: SaveData; report: BattleReport } {
  let next: SaveData = {
    ...save,
    inventory: { ...save.inventory, potions: { ...input.potionsLeft } },
    stats: {
      ...save.stats,
      battles: save.stats.battles + 1,
      wins: save.stats.wins + (input.won ? 1 : 0),
      losses: save.stats.losses + (input.won ? 0 : 1),
      wordsPlayed: save.stats.wordsPlayed + input.stats.words.length,
      longestWord: input.stats.longestWord && input.stats.longestWord.length > save.stats.longestWord.length ? input.stats.longestWord : save.stats.longestWord,
      bestDamage: Math.max(save.stats.bestDamage, input.stats.bestDamage),
      gemsUsed: save.stats.gemsUsed + input.stats.gemsUsed,
      enemiesDefeated: input.won ? { ...save.stats.enemiesDefeated, [input.enemy.archetypeId]: (save.stats.enemiesDefeated[input.enemy.archetypeId] ?? 0) + 1 } : save.stats.enemiesDefeated,
    },
  };
  next = recordWords(next, input.stats.words, input.damageByWord);
  const report: BattleReport = { won: input.won, exp: 0, gold: 0, treasures: [], potions: {}, levelUp: null, chapterCompleted: null, firstClear: false, achievements: [] };

  if (input.won) {
    const node = input.nodeId ? NODE_BY_ID[input.nodeId] : undefined;
    const valid = !node || isNodeUnlocked(save, node); // không cho nhận thưởng trận chưa mở
    const firstClear = !!node && valid && !save.campaign.claimed.includes(`node:${node.id}`);
    const factor = (input.rewardFactor ?? 1) * (node && !firstClear ? REPLAY_REWARD_FACTOR : 1);
    report.exp = Math.round(enemyExp(input.enemy.level, input.enemy.rank) * factor);
    report.gold = Math.round(enemyGold(input.enemy.level, input.enemy.rank) * factor) + (firstClear ? node!.reward.gold : 0);
    report.firstClear = firstClear;

    if (node && valid) {
      const prev = next.campaign.completedNodes[node.id];
      next = {
        ...next,
        campaign: {
          ...next.campaign,
          completedNodes: { ...next.campaign.completedNodes, [node.id]: { clears: (prev?.clears ?? 0) + 1, firstClearedAt: prev?.firstClearedAt ?? new Date().toISOString() } },
          claimed: firstClear ? [...next.campaign.claimed, `node:${node.id}`] : next.campaign.claimed,
          currentChapterId: node.chapterId,
        },
      };
      if (firstClear) {
        const t = addTreasures(next, node.reward.treasureIds);
        next = addPotions(t.save, node.reward.potions);
        report.treasures.push(...t.added);
        report.potions = { ...node.reward.potions };
      }
      const chapter = CHAPTER_BY_ID[node.chapterId];
      if (isChapterCompleted(next, chapter) && !next.campaign.claimed.includes(`chapter:${chapter.id}`)) {
        next = { ...next, campaign: { ...next.campaign, claimed: [...next.campaign.claimed, `chapter:${chapter.id}`] } };
        report.chapterCompleted = chapter.id;
        const following = `ch-${String(chapter.index + 1).padStart(2, "0")}`;
        if (CHAPTER_BY_ID[following]) next = { ...next, campaign: { ...next.campaign, currentChapterId: following } };
      }
    }

    next = { ...next, player: { ...next.player, gold: next.player.gold + report.gold } };
    const leveled = grantExp(next, report.exp);
    next = leveled.save;
    report.levelUp = leveled.levelUp;
  }

  const ach = checkAchievements(next);
  next = ach.save;
  report.achievements = ach.unlocked;
  return { save: { ...next, savedAt: new Date().toISOString() }, report };
}

/** Mở rương trên bản đồ (trận loại "treasure"): nhận đúng một lần. */
export function openTreasure(save: SaveData, nodeId: string): { save: SaveData; report: BattleReport | null } {
  const node = NODE_BY_ID[nodeId];
  if (!node || node.kind !== "treasure" || !isNodeUnlocked(save, node) || isNodeCleared(save, node.id)) return { save, report: null };
  let next: SaveData = {
    ...save,
    campaign: {
      ...save.campaign,
      completedNodes: { ...save.campaign.completedNodes, [node.id]: { clears: 1, firstClearedAt: new Date().toISOString() } },
      claimed: [...save.campaign.claimed, `node:${node.id}`],
    },
    player: { ...save.player, gold: save.player.gold + node.reward.gold },
  };
  const t = addTreasures(next, node.reward.treasureIds);
  next = addPotions(t.save, node.reward.potions);
  const ach = checkAchievements(next);
  return {
    save: ach.save,
    report: { won: true, exp: 0, gold: node.reward.gold, treasures: t.added, potions: node.reward.potions, levelUp: null, chapterCompleted: null, firstClear: true, achievements: ach.unlocked },
  };
}

/** Tên hiển thị của đối thủ trong trận chiến dịch (boss có danh hiệu riêng). */
export function enemyTitle(nodeId: string | undefined, fallback: string) {
  const node = nodeId ? NODE_BY_ID[nodeId] : undefined;
  return node?.kind === "boss" ? BOSS_TITLE[node.chapterId] ?? fallback : fallback;
}
