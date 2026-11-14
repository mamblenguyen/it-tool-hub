// Kiểu dữ liệu dùng chung của 365 Word Quest (engine thuần TypeScript, không phụ thuộc React).

export type Tier = "bronze" | "silver" | "gold" | "special";
export type GemId = "amethyst" | "emerald" | "garnet" | "ruby" | "sapphire" | "diamond" | "crystal";
export type Element = "physical" | "fire" | "ice" | "poison" | "light" | "shadow" | "nature";
export type TileEffect = "locked" | "smashed" | "plague";

/** Một ô chữ trên bảng 4 × 4. `letter` là "a"–"z" hoặc "qu" (ô đặc biệt, tính 2 chữ cái). */
export interface LetterTile {
  id: string;
  letter: string;
  tier: Tier;
  baseValue: number;
  /** Ngọc gắn trên ô (xuất hiện sau từ dài) */
  gem: GemId | null;
  effects: TileEffect[];
  /** Ô bị khoá: không chọn được */
  locked: boolean;
  /** Ô bị đập vỡ: không chọn được cho tới khi được thay */
  damaged: boolean;
  /** Số lượt còn lại của hiệu ứng khoá / vỡ / dịch bệnh */
  effectTurns: number;
}

export type StatusId =
  | "poison"
  | "burn"
  | "freeze"
  | "stun"
  | "powerDown"
  | "powerUp"
  | "weakness"
  | "lifeLeech"
  | "shield"
  | "immunity"
  | "regen";

export type Side = "hero" | "enemy";

/** Một hiệu ứng đang tác động lên một bên. */
export interface StatusInstance {
  id: StatusId;
  /** Số lượt còn lại */
  turns: number;
  /** Cường độ: sát thương mỗi lượt (poison, burn, regen) hoặc tỉ lệ (powerUp 0.4 = +40%...) */
  potency: number;
  source: Side | "item";
  target: Side;
}

export interface Combatant {
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
  statuses: StatusInstance[];
}

export type EnemyRank = "normal" | "elite" | "boss";

export type SkillKind = "attack" | "status" | "heal" | "buff" | "tile" | "drain";

export interface Skill {
  id: string;
  name: string;
  kind: SkillKind;
  /** Hệ số nhân với attack của quái (attack / drain) hoặc % máu tối đa (heal) */
  power: number;
  element: Element;
  /** Hiệu ứng gây cho người chơi (status) hoặc tự buff (buff) */
  status?: { id: StatusId; turns: number; potency: number };
  /** Tác động lên bảng chữ */
  tile?: { effect: TileEffect; count: number; turns: number };
  /** Hút máu: % sát thương gây ra được hồi cho quái */
  leech?: number;
}

export type Condition =
  | { type: "always" }
  | { type: "hpBelow"; ratio: number }
  | { type: "turnEvery"; every: number; offset?: number }
  | { type: "heroHasNo"; status: StatusId }
  | { type: "selfHasNo"; status: StatusId }
  | { type: "heroHpAbove"; ratio: number };

export interface BehaviorRule {
  when: Condition;
  use: string;
  /** Số lượt phải chờ trước khi dùng lại */
  cooldown?: number;
}

/** AI có tính quyết định: luật ưu tiên (kèm cooldown), không khớp luật nào thì dùng vòng xoay. */
export interface Behavior {
  rules: BehaviorRule[];
  rotation: string[];
}

export interface BossPhase {
  /** Bắt đầu phase khi HP ≤ tỉ lệ này */
  hpBelow: number;
  name: string;
  /** Kỹ năng dùng ngay khi vào phase (một lần) */
  onEnter?: string;
  behavior: Behavior;
  attackMultiplier: number;
  defenseBonus: number;
}

export interface EnemyArchetype {
  id: string;
  name: string;
  behaviorName: string;
  description: string;
  base: { hp: number; attack: number; defense: number };
  skills: Skill[];
  behavior: Behavior;
  /** Hành vi riêng khi là tinh anh (mạnh hơn, thêm kỹ năng) */
  eliteBehavior: Behavior;
  bossPhases: BossPhase[];
  resistances: Element[];
  weaknesses: Element[];
  statusImmunities: StatusId[];
  assetId: string;
}

/** Quái trong một trận (đúng giao diện Enemy của đặc tả + trạng thái chiến đấu). */
export interface EnemyInstance extends Combatant {
  id: string;
  archetypeId: string;
  name: string;
  rank: EnemyRank;
  level: number;
  /** = hp (tên theo đặc tả) */
  health: number;
  maxHealth: number;
  behavior: string;
  skills: string[];
  resistances: Element[];
  weaknesses: Element[];
  statusImmunities: StatusId[];
  statusEffects: string[];
  rewards: string[];
  assetId: string;
  phaseIndex: number;
  cooldowns: Record<string, number>;
  /** Số hành động đã làm (vị trí trong vòng xoay kỹ năng) */
  actionCount: number;
}

export type TreasureRarity = "common" | "rare" | "epic" | "legendary";
export type TreasureCategory = "attack" | "defense" | "healing" | "damage" | "letters" | "resist" | "vocabulary" | "special";

export type TreasureEffect =
  | { type: "attackPct"; value: number }
  | { type: "defense"; value: number }
  | { type: "maxHp"; value: number }
  | { type: "regen"; value: number }
  | { type: "critChance"; value: number }
  | { type: "letterBonus"; letters: string; pct: number }
  | { type: "longWordPct"; minLength: number; pct: number }
  | { type: "resist"; statuses: StatusId[] }
  | { type: "gemChance"; value: number }
  | { type: "healOnWord"; minLength: number; pct: number }
  | { type: "firstStrike"; pct: number }
  | { type: "elementOnLetters"; letters: string; element: Element }
  | { type: "hints"; perBattle: number }
  | { type: "potionPower"; pct: number }
  | { type: "lifeSteal"; pct: number }
  | { type: "thorns"; pct: number };

export interface Treasure {
  id: string;
  name: string;
  description: string;
  rarity: TreasureRarity;
  category: TreasureCategory;
  effects: TreasureEffect[];
  unlock: string;
  icon: string;
  color: string;
}

export type PotionId = "health" | "power" | "purify";

export interface Gem {
  id: GemId;
  name: string;
  color: string;
  /** Giá trị cộng thêm vào ô */
  bonusValue: number;
  element: Element;
  effect: string;
  /** Độ dài từ tối thiểu để tạo ra ngọc này */
  minWordLength: number;
}

export type SpecialRule =
  | "extraVowels"
  | "scarceVowels"
  | "lockedStart"
  | "plagueStart"
  | "gemStart"
  | "enemyRegen"
  | "enemyFury"
  | "longWordBonus"
  | "noScramble"
  | "rareLetters";

export type NodeKind = "battle" | "elite" | "boss" | "treasure";

export interface BattleNode {
  id: string;
  chapterId: string;
  kind: NodeKind;
  name: string;
  enemy: { archetypeId: string; rank: EnemyRank; level: number } | null;
  difficulty: 1 | 2 | 3 | 4 | 5;
  board: { vowelBias: number; rareBias: number };
  specialRules: SpecialRule[];
  reward: { gold: number; treasureIds: string[]; potions: Partial<Record<PotionId, number>> };
  unlockCondition: string[];
}

export interface Chapter {
  id: string;
  bookId: string;
  index: number;
  name: string;
  description: string;
  theme: string;
  nodes: BattleNode[];
  bossId: string;
  rewardIds: string[];
  unlockCondition: string[];
  recommendedLevel: number;
}

export interface Book {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  themes: string[];
}
