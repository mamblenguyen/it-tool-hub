// Cấu hình luật chơi của 365 Word Quest. MỌI con số ở đây là THIẾT KẾ RIÊNG của game (không phải thông số của trò chơi khác),
// được cân bằng bằng test mô phỏng (balance.test.ts). Giải thích trong docs/word-quest/GAME_RULES.md.
import type { PotionId, Tier } from "./types";

/* ------------------------------- Bảng chữ ------------------------------- */

export const BOARD_SIZE = 16;
export const BOARD_COLUMNS = 4;
export const MIN_WORD_LETTERS = 3;
export const VOWELS = new Set(["a", "e", "i", "o", "u"]);
/** Số nguyên âm trên bảng (tính ô thường, không khoá/vỡ) luôn được giữ trong khoảng này */
export const VOWEL_RANGE = { min: 4, max: 7 };
/** Tối đa số ô của cùng một chữ cái trên bảng */
export const MAX_SAME_LETTER = 3;

/** Bậc giá trị của từng chữ: chữ càng hiếm càng đáng giá. */
export const LETTER_TIER: Record<string, Tier> = {
  a: "bronze", d: "bronze", e: "bronze", g: "bronze", i: "bronze", l: "bronze", n: "bronze", o: "bronze", r: "bronze", s: "bronze", t: "bronze", u: "bronze",
  b: "silver", c: "silver", f: "silver", h: "silver", k: "silver", m: "silver", p: "silver", v: "silver", w: "silver", y: "silver",
  j: "gold", x: "gold", z: "gold",
  qu: "special",
};

export const TIER_VALUE: Record<Tier, number> = { bronze: 1, silver: 1.5, gold: 2.25, special: 2.75 };

/** Trọng số xuất hiện khi rút chữ mới (gần với tần suất chữ trong tiếng Anh, làm tròn cho dễ chơi). */
export const LETTER_WEIGHTS: Record<string, number> = {
  e: 12, a: 9, i: 8, o: 8, u: 4,
  t: 8, n: 7, s: 7, r: 7, l: 5, d: 4, g: 3,
  h: 4, c: 3, m: 3, p: 3, b: 2, f: 2, y: 2, w: 2, k: 1.5, v: 1.2,
  j: 0.4, x: 0.4, z: 0.4, qu: 0.6,
};

/* ------------------------------- Sát thương ------------------------------- */

export const COMBAT = {
  /** sát thương thô = giá trị từ × hệ số độ dài × attack × DAMAGE_SCALE */
  damageScale: 0.35,
  /** hệ số độ dài: 1 + perLetter × (n − 3) + perLongLetter × max(0, n − 6) */
  lengthPerLetter: 0.35,
  lengthPerLongLetter: 0.25,
  /** mỗi điểm phòng thủ của quái trừ chừng này sát thương */
  defenseFactor: 0.6,
  baseCritChance: 0.05,
  /** từ từ 7 chữ trở lên có thêm tỉ lệ chí mạng */
  longWordCritBonus: 0.1,
  critMultiplier: 1.5,
  weaknessMultiplier: 1.5,
  resistanceMultiplier: 0.5,
  /** dùng lại một từ trong cùng trận chỉ gây một nửa sát thương */
  echoPenalty: 0.5,
  /** quái đánh: attack × sức mạnh kỹ năng − phòng thủ người chơi × heroDefenseFactor */
  heroDefenseFactor: 0.5,
  shieldReduction: 0.4,
  weaknessTaken: 0.3,
  powerUp: 0.4,
  powerDown: 0.35,
};

/* ------------------------------- Nhân vật & cấp độ ------------------------------- */

export const HERO = {
  maxLevel: 40,
  base: { hp: 60, attack: 10, defense: 2 },
  perLevel: { hp: 11, attack: 1.1, defense: 0.5 },
};

/** EXP cần để lên từ cấp `level` sang cấp tiếp theo. */
export const expToNext = (level: number) => Math.round(45 * Math.pow(level, 1.55));

export const RANK = {
  normal: { hp: 1, attack: 1, defense: 0, exp: 1, gold: 1 },
  elite: { hp: 1.6, attack: 1.2, defense: 1, exp: 2, gold: 2 },
  boss: { hp: 2.6, attack: 1.25, defense: 2, exp: 5, gold: 5 },
} as const;

/** Chỉ số quái theo cấp: tăng đều để cân với chỉ số người chơi (xem balance.test.ts). */
export const ENEMY_SCALING = { hpPerLevel: 0.13, attackPerLevel: 0.075, defensePerLevel: 0.3 };

export const enemyExp = (level: number, rank: keyof typeof RANK) => Math.round(14 * Math.pow(level, 1.3) * RANK[rank].exp);
export const enemyGold = (level: number, rank: keyof typeof RANK) => Math.round((4 + level * 2) * RANK[rank].gold);
/** Đánh lại màn đã qua: nhận ít hơn (không có vật phẩm) */
export const REPLAY_REWARD_FACTOR = 0.5;

/* ------------------------------- Bình thuốc ------------------------------- */

export const POTIONS: Record<PotionId, { name: string; description: string; price: number; color: string }> = {
  health: { name: "Health Potion", description: "Hồi 40% máu tối đa.", price: 30, color: "#e5484d" },
  power: { name: "Power Potion", description: "Từ tiếp theo trong 3 lượt mạnh thêm 40%.", price: 45, color: "#f5a524" },
  purify: { name: "Purify Potion", description: "Xoá mọi hiệu ứng xấu, làm sạch ô bị khoá / vỡ / nhiễm độc.", price: 40, color: "#3fb8af" },
};
export const POTION_HEAL = 0.4;
export const MAX_POTIONS = 9;
export const STARTING_POTIONS: Record<PotionId, number> = { health: 2, power: 0, purify: 1 };

export const TREASURE_SLOTS = 3;
