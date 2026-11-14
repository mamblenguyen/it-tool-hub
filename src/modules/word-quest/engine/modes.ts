// Chế độ chơi phụ. Tất cả dùng lại Battle Engine / Word Engine — mỗi chế độ chỉ định nghĩa cách tạo đối thủ, phần thưởng
// và điều kiện kết thúc. Thêm chế độ mới = thêm một mục vào MODES (+ giao diện nếu cần).
import { ENEMIES } from "../data/enemies";
import { CHAPTERS_DATA } from "../data/campaign";
import type { SaveData } from "../storage/save-schema";
import type { EnemyRank, LetterTile, SpecialRule } from "../types";
import { lengthMultiplier } from "./damage-engine";
import { createRng, nextInt } from "./rng";
import { letterCount, tileValue } from "./word-engine";

export type ModeId = "campaign" | "arena" | "bossRush" | "daily" | "endless" | "wordMaster";

export interface ModeInfo {
  id: Exclude<ModeId, "campaign">;
  name: string;
  description: string;
  /** Điều kiện mở (để hiển thị), và hàm kiểm tra */
  requirement: string;
  unlocked: (save: SaveData) => boolean;
}

const chaptersDone = (save: SaveData) => CHAPTERS_DATA.filter((c) => save.campaign.claimed.includes(`chapter:${c.id}`));

export const MODES: ModeInfo[] = [
  { id: "arena", name: "Arena", description: "Đấu tự do với đối thủ ngang cấp. Thưởng 60% EXP / vàng, không mất tiến trình.", requirement: "Hoàn thành chương 1", unlocked: (s) => chaptersDone(s).length >= 1 },
  { id: "daily", name: "Daily Word Challenge", description: "Mỗi ngày một đối thủ và bảng chữ giống nhau cho mọi người. Ghi điểm cao nhất trong ngày.", requirement: "Luôn mở", unlocked: () => true },
  { id: "wordMaster", name: "Word Master", description: "90 giây ghép càng nhiều từ càng tốt trên một bảng 4 × 4. Luyện tốc độ và vốn từ.", requirement: "Luôn mở", unlocked: () => true },
  { id: "bossRush", name: "Boss Rush", description: "Đánh liên tiếp các boss đã gặp, máu không hồi giữa các trận.", requirement: "Hoàn thành 3 chương", unlocked: (s) => chaptersDone(s).length >= 3 },
  { id: "endless", name: "Endless Battle", description: "Các đợt quái mạnh dần, đi được bao xa?", requirement: "Hoàn thành 5 chương", unlocked: (s) => chaptersDone(s).length >= 5 },
];

export type Encounter = { archetypeId: string; rank: EnemyRank; level: number; rules: SpecialRule[]; seed: string; rewardFactor: number };

const metArchetypes = (save: SaveData) => {
  const met = Object.keys(save.stats.enemiesDefeated);
  return met.length ? met : ["slime", "goblin"];
};

/** Arena: đối thủ ngẫu nhiên trong các loại đã từng đánh bại, ngang cấp người chơi. */
export function arenaEncounter(save: SaveData, seed: string): Encounter {
  const rng = createRng(seed);
  const pool = metArchetypes(save);
  return { archetypeId: pool[nextInt(rng, pool.length)], rank: nextInt(rng, 4) === 0 ? "elite" : "normal", level: save.player.level, rules: [], seed, rewardFactor: 0.6 };
}

/** Boss Rush: các boss của những chương đã hoàn thành, theo thứ tự chương. */
export function bossRushQueue(save: SaveData): Encounter[] {
  const seen = new Set<string>();
  return chaptersDone(save)
    .filter((c) => !seen.has(c.bossId) && seen.add(c.bossId))
    .map((c, i) => ({ archetypeId: c.bossId, rank: "boss" as const, level: Math.max(1, save.player.level - 1 + Math.floor(i / 2)), rules: [], seed: `rush-${c.id}`, rewardFactor: 0.5 }));
}

/** Daily: cùng ngày → cùng đối thủ, cùng seed bảng chữ cho mọi người. */
export function dailyEncounter(date: string, playerLevel: number): Encounter {
  const rng = createRng(`daily-${date}`);
  const archetype = ENEMIES[nextInt(rng, ENEMIES.length)];
  const rules: SpecialRule[][] = [[], ["rareLetters"], ["longWordBonus"], ["extraVowels"], ["gemStart"]];
  return { archetypeId: archetype.id, rank: "elite", level: Math.max(3, playerLevel), rules: rules[nextInt(rng, rules.length)], seed: `daily-${date}`, rewardFactor: 0.8 };
}

/** Điểm Daily: sát thương gây ra + thưởng thắng nhanh. */
export const dailyScore = (won: boolean, damageDealt: number, turns: number) => Math.max(0, Math.round(damageDealt + (won ? Math.max(100, 600 - turns * 25) : 0)));

/** Endless: đợt `wave` (1, 2, ...): mạnh dần, tinh anh mỗi đợt 5, boss mỗi đợt 10. */
export function endlessEncounter(save: SaveData, wave: number, runSeed: string): Encounter {
  const rng = createRng(`${runSeed}-${wave}`);
  const archetype = ENEMIES[nextInt(rng, ENEMIES.length)];
  const rank: EnemyRank = wave % 10 === 0 ? "boss" : wave % 5 === 0 ? "elite" : "normal";
  return { archetypeId: archetype.id, rank, level: Math.max(1, save.player.level - 2 + wave), rules: wave >= 15 ? ["enemyFury"] : [], seed: `${runSeed}-${wave}`, rewardFactor: 0.4 };
}

/** Word Master: điểm một từ (không có quái) — giá trị chữ × hệ số độ dài × 10. */
export function wordMasterScore(tiles: readonly LetterTile[]) {
  const letters = letterCount(tiles);
  return Math.round(tiles.reduce((s, t) => s + tileValue(t), 0) * lengthMultiplier(letters) * 10);
}

export const WORD_MASTER_SECONDS = 90;

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
