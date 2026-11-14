// Battle engine: máy trạng thái của một trận, dạng reducer THUẦN (state, action) → state.
//
//  PLAYER_TURN ──SUBMIT──▶ VALIDATING_WORD ──▶ PLAYER_ATTACK ──▶ (quái chết? VICTORY) ──▶ ENEMY_TURN ──▶ STATUS_UPDATE
//       ▲   └─SCRAMBLE (mất lượt)────────────────────────────────────────▶ ENEMY_TURN        │ (chết? VICTORY / DEFEAT)
//       └──────────────────────── NEXT_TURN ◀─────────────────────────────────────────────────┘
//
// Chống xử lý trùng / race condition:
//  - Mỗi lần đổi phase `seq` tăng 1. Phase tự động chỉ chuyển tiếp bằng ADVANCE mang đúng `seq` hiện tại: hẹn giờ cũ /
//    bấm đúp đều bị bỏ qua → một lượt không bao giờ xử lý hai lần, quái không phản công hai lần.
//  - Hành động của người chơi (chọn chữ, gửi từ, xáo, dùng thuốc) chỉ nhận ở PLAYER_TURN; trận đã kết thúc thì bỏ qua mọi hành động.
//  - Hành động của quái được tính ĐÚNG MỘT LẦN khi vào ENEMY_TURN.
// Giao diện chỉ hiển thị state và gửi ADVANCE sau thời gian animation (một hẹn giờ duy nhất, hook useBattle).
import { STARTING_POTIONS } from "../config";
import type { EnemyInstance, LetterTile, PotionId, SpecialRule, StatusInstance } from "../types";
import { calculateDamage, calculateEnemyHit, type DamageResult } from "./damage-engine";
import type { WordChecker } from "./dictionary";
import { afterAction, chooseSkill, currentPhase, makeEnemy, skillOf, updatePhase } from "./enemy-engine";
import { gemEffects, gemsFromWord } from "./gem-engine";
import { canUsePotion, drinkPotion } from "./potion-engine";
import { createRng, nextFloat, type Rng } from "./rng";
import { applyStatus, cleanse, consumeSkip, skipsTurn, tickStatuses } from "./status-engine";
import { buildLoadout, type Loadout } from "./treasure-engine";
import {
  afflictTiles, applyStartRules, bestWord, biasFor, checkSelection, cleanseBoard, createBoard, isPlayable, replaceTiles, scrambleBoard,
  selectedTiles, tickTiles, toggleTile, type BoardBias,
} from "./word-engine";
import { tilesFor } from "./dictionary";

export type BattlePhase = "PLAYER_TURN" | "VALIDATING_WORD" | "PLAYER_ATTACK" | "ENEMY_TURN" | "STATUS_UPDATE" | "NEXT_TURN" | "VICTORY" | "DEFEAT";

export const INTERACTIVE_PHASES: ReadonlySet<BattlePhase> = new Set(["PLAYER_TURN"]);
export const TERMINAL_PHASES: ReadonlySet<BattlePhase> = new Set(["VICTORY", "DEFEAT"]);

export interface HeroState {
  name: string;
  level: number;
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
  statuses: StatusInstance[];
}

export type LogTone = "damage" | "crit" | "heal" | "status" | "info" | "enemy" | "warn";
export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  tone: LogTone;
}

export interface BattleSetup {
  seed: number | string;
  hero: { name: string; level: number; maxHp: number; attack: number; defense: number; hp?: number };
  equipped: (string | null)[];
  potions: Record<PotionId, number>;
  enemy: { archetypeId: string; rank: EnemyInstance["rank"]; level: number };
  rules: SpecialRule[];
  board?: Partial<BoardBias>;
  modeId: string;
  nodeId?: string;
}

export interface BattleStats {
  words: string[];
  bestWord: string | null;
  bestDamage: number;
  longestWord: string | null;
  gemsUsed: number;
  damageDealt: number;
  damageTaken: number;
  potionsUsed: number;
  crits: number;
}

export interface BattleState {
  seq: number;
  phase: BattlePhase;
  turn: number;
  rng: Rng;
  hero: HeroState;
  enemy: EnemyInstance;
  board: LetterTile[];
  selection: string[];
  bias: BoardBias;
  rules: SpecialRule[];
  equipped: (string | null)[];
  potions: Record<PotionId, number>;
  hintsLeft: number;
  usedWords: Record<string, number>;
  /** Từ đang được kiểm tra (VALIDATING_WORD) */
  pending: { tileIds: string[]; word: string; letters: number } | null;
  lastDamage: DamageResult | null;
  lastEnemyAction: { skill: string; damage: number; healed: number; skipped: boolean } | null;
  /** Phản hồi ngắn cho người chơi (từ sai, ô bị khoá...) */
  message: { text: string; tone: "warn" | "info" } | null;
  /** Gợi ý từ (vật phẩm Scholar's Lens) */
  hint: string | null;
  log: LogEntry[];
  stats: BattleStats;
  setup: Pick<BattleSetup, "modeId" | "nodeId" | "enemy">;
}

export type BattleAction =
  | { type: "TOGGLE_TILE"; tileId: string }
  | { type: "CLEAR" }
  | { type: "SUBMIT" }
  | { type: "SCRAMBLE" }
  | { type: "USE_POTION"; potion: PotionId }
  | { type: "HINT" }
  | { type: "ADVANCE"; seq: number };

const MAX_LOG = 60;

/* ------------------------------- Khởi tạo ------------------------------- */

export function startBattle(setup: BattleSetup, dict?: WordChecker): BattleState {
  const rng = createRng(setup.seed);
  const loadout = buildLoadout(setup.equipped);
  const bias = biasFor(setup.rules, { vowelBias: setup.board?.vowelBias ?? 0, rareBias: setup.board?.rareBias ?? 0 });
  const board = applyStartRules(rng, createBoard(rng, bias, dict), setup.rules);
  const maxHp = setup.hero.maxHp + loadout.maxHp;
  const enemy = makeEnemy(setup.enemy.archetypeId, setup.enemy.rank, setup.enemy.level, setup.rules);
  const state: BattleState = {
    seq: 0,
    phase: "PLAYER_TURN",
    turn: 1,
    rng,
    hero: {
      name: setup.hero.name,
      level: setup.hero.level,
      maxHp,
      hp: Math.min(maxHp, Math.max(1, setup.hero.hp ?? maxHp)),
      attack: setup.hero.attack,
      defense: setup.hero.defense + loadout.defense,
      statuses: [],
    },
    enemy,
    board,
    selection: [],
    bias,
    rules: setup.rules,
    equipped: setup.equipped,
    potions: { ...STARTING_POTIONS, ...setup.potions },
    hintsLeft: loadout.hints,
    usedWords: {},
    pending: null,
    lastDamage: null,
    lastEnemyAction: null,
    message: null,
    hint: null,
    log: [],
    stats: { words: [], bestWord: null, bestDamage: 0, longestWord: null, gemsUsed: 0, damageDealt: 0, damageTaken: 0, potionsUsed: 0, crits: 0 },
    setup: { modeId: setup.modeId, nodeId: setup.nodeId, enemy: setup.enemy },
  };
  return log(state, `${enemy.name} (cấp ${enemy.level}) xuất hiện!`, "info");
}

/* ------------------------------- Tiện ích ------------------------------- */

function log(s: BattleState, text: string, tone: LogTone): BattleState {
  const id = (s.log[0]?.id ?? 0) + 1;
  return { ...s, log: [{ id, turn: s.turn, text, tone }, ...s.log].slice(0, MAX_LOG) };
}

const go = (s: BattleState, phase: BattlePhase): BattleState => ({ ...s, phase, seq: s.seq + 1 });
const loadoutOf = (s: BattleState): Loadout => buildLoadout(s.equipped);
const heal = (s: BattleState, amount: number): BattleState => ({ ...s, hero: { ...s.hero, hp: Math.min(s.hero.maxHp, s.hero.hp + Math.max(0, Math.round(amount))) } });
const statusName: Record<string, string> = {
  poison: "trúng độc", burn: "bị bỏng", freeze: "bị đóng băng", stun: "bị choáng", powerDown: "bị suy giảm sức mạnh", powerUp: "được cường hoá",
  weakness: "bị suy yếu", lifeLeech: "hút máu", shield: "dựng khiên", immunity: "miễn nhiễm hiệu ứng", regen: "hồi phục dần",
};

/* ------------------------------- Lượt người chơi ------------------------------- */

function onSubmit(s: BattleState, dict: WordChecker): BattleState {
  const check = checkSelection(s.board, s.selection, dict);
  if (!check.ok) {
    const text = check.reason === "tooShort" ? "Từ phải có ít nhất 3 chữ cái." : check.reason === "unusableTile" ? "Có ô không dùng được (bị khoá hoặc vỡ)." : `"${check.word.toUpperCase()}" không có trong từ điển.`;
    return { ...s, message: { text, tone: "warn" } };
  }
  return go({ ...s, pending: { tileIds: [...s.selection], word: check.word, letters: check.letters }, message: null, hint: null }, "VALIDATING_WORD");
}

/** Gây sát thương bằng từ đã kiểm tra: tính sát thương, hiệu ứng ngọc, vật phẩm, thay ô đã dùng. */
function resolveAttack(s: BattleState): BattleState {
  const pending = s.pending!;
  const tiles = selectedTiles(s.board, pending.tileIds);
  const loadout = loadoutOf(s);
  const rng = { ...s.rng };
  const repeat = (s.usedWords[pending.word] ?? 0) > 0;
  const damage = calculateDamage({
    tiles,
    letters: pending.letters,
    heroAttack: s.hero.attack,
    heroStatuses: s.hero.statuses,
    loadout,
    enemy: s.enemy,
    isFirstWord: s.stats.words.length === 0,
    isRepeat: repeat,
    rules: s.rules,
    critRoll: nextFloat(rng),
  });

  let next: BattleState = { ...s, rng, lastDamage: damage, pending: null, selection: [] };
  const hp = Math.max(0, s.enemy.hp - damage.finalDamage);
  next = { ...next, enemy: { ...next.enemy, hp, health: hp } };
  next = log(next, `${pending.word.toUpperCase()} gây ${damage.finalDamage} sát thương${damage.critical ? " — CHÍ MẠNG!" : ""}.`, damage.critical ? "crit" : "damage");

  // hiệu ứng ngọc
  for (const effect of gemEffects(tiles, s.hero.attack)) {
    if (effect.kind === "healHero") {
      const before = next.hero.hp;
      next = heal(next, next.hero.maxHp * effect.ratio);
      if (next.hero.hp > before) next = log(next, `Amethyst hồi ${next.hero.hp - before} máu.`, "heal");
    } else if (effect.kind === "cleanseHero") {
      next = { ...next, hero: cleanse(next.hero), board: cleanseBoard(rng, next.board, next.bias) };
      next = log(next, "Crystal thanh tẩy mọi hiệu ứng xấu.", "status");
    } else if (effect.kind === "enemyStatus" && next.enemy.hp > 0) {
      const r = applyStatus(next.enemy, effect.status, next.enemy.statusImmunities);
      next = { ...next, enemy: r.target };
      next = log(next, r.applied ? `${next.enemy.name} ${statusName[effect.status.id]}.` : `${next.enemy.name} kháng hiệu ứng ${statusName[effect.status.id]}.`, "status");
    } else if (effect.kind === "heroStatus") {
      next = { ...next, hero: applyStatus(next.hero, effect.status).target };
      next = log(next, `Bạn ${statusName[effect.status.id]}.`, "status");
    }
  }

  // vật phẩm sau đòn đánh
  if (loadout.lifeSteal > 0) {
    const before = next.hero.hp;
    next = heal(next, damage.finalDamage * loadout.lifeSteal);
    if (next.hero.hp > before) next = log(next, `Hút ${next.hero.hp - before} máu.`, "heal");
  }
  for (const rule of loadout.healOnWord) {
    if (pending.letters >= rule.minLength) {
      const before = next.hero.hp;
      next = heal(next, next.hero.maxHp * rule.pct);
      if (next.hero.hp > before) next = log(next, `Từ dài hồi ${next.hero.hp - before} máu.`, "heal");
    }
  }

  // ô nhiễm độc: dùng vào thì người chơi bị độc
  if (tiles.some((t) => t.effects.includes("plague"))) {
    const r = applyStatus(next.hero, { id: "poison", turns: 3, potency: Math.max(2, Math.round(next.hero.maxHp * 0.03)), source: "enemy", target: "hero" }, loadout.resist);
    next = { ...next, hero: r.target };
    next = log(next, r.applied ? "Bạn dùng ô nhiễm độc và bị trúng độc!" : "Vật phẩm giúp bạn kháng ô nhiễm độc.", "warn");
  }

  // thay ô đã dùng, sinh ngọc từ từ dài
  const gems = gemsFromWord(rng, pending.letters, loadout);
  next = { ...next, board: replaceTiles(rng, next.board, pending.tileIds, next.bias, gems) };
  if (gems.length) next = log(next, `Từ dài tạo ra ngọc ${gems.join(", ")}!`, "info");

  const stats = next.stats;
  const longest = !stats.longestWord || pending.letters > stats.longestWord.length ? pending.word : stats.longestWord;
  next = {
    ...next,
    usedWords: { ...next.usedWords, [pending.word]: (next.usedWords[pending.word] ?? 0) + 1 },
    stats: {
      ...stats,
      words: [...stats.words, pending.word],
      bestWord: damage.finalDamage > stats.bestDamage ? pending.word : stats.bestWord,
      bestDamage: Math.max(stats.bestDamage, damage.finalDamage),
      longestWord: longest,
      gemsUsed: stats.gemsUsed + tiles.filter((t) => t.gem).length,
      damageDealt: stats.damageDealt + damage.finalDamage,
      crits: stats.crits + (damage.critical ? 1 : 0),
    },
  };
  return next;
}

/* ------------------------------- Lượt quái ------------------------------- */

/** Quái hành động (gọi đúng một lần khi vào ENEMY_TURN). */
function enemyAct(s: BattleState): BattleState {
  const skip = skipsTurn(s.enemy);
  if (skip) {
    const next = { ...s, enemy: consumeSkip(s.enemy, skip), lastEnemyAction: { skill: skip, damage: 0, healed: 0, skipped: true } };
    return log(next, `${s.enemy.name} ${skip === "freeze" ? "bị đóng băng" : "bị choáng"} và mất lượt.`, "status");
  }
  const loadout = loadoutOf(s);
  const rng = { ...s.rng };
  const skill = chooseSkill(s.enemy, { turn: s.turn, hero: s.hero });
  const phase = currentPhase(s.enemy);
  let next: BattleState = { ...s, rng };
  let damage = 0;
  let healed = 0;

  if (skill.kind === "attack" || skill.kind === "drain" || (skill.kind === "tile" && skill.power > 0)) {
    damage = calculateEnemyHit({ attack: s.enemy.attack, power: skill.power, phaseMultiplier: phase?.attackMultiplier ?? 1, heroDefense: s.hero.defense, heroStatuses: s.hero.statuses, enemyStatuses: s.enemy.statuses });
    next = { ...next, hero: { ...next.hero, hp: Math.max(0, next.hero.hp - damage) } };
    next = log(next, `${s.enemy.name} dùng ${skill.name}: −${damage} máu.`, "enemy");
    if (skill.leech) {
      healed = Math.min(next.enemy.maxHp - next.enemy.hp, Math.round(damage * skill.leech));
      if (healed > 0) next = log({ ...next, enemy: { ...next.enemy, hp: next.enemy.hp + healed, health: next.enemy.hp + healed } }, `${s.enemy.name} hút ${healed} máu.`, "enemy");
    }
    if (loadout.thorns > 0 && damage > 0) {
      const reflected = Math.max(1, Math.round(damage * loadout.thorns));
      const hp = Math.max(0, next.enemy.hp - reflected);
      next = log({ ...next, enemy: { ...next.enemy, hp, health: hp } }, `Gai phản lại ${reflected} sát thương.`, "damage");
    }
  }
  if (skill.kind === "heal") {
    healed = Math.min(next.enemy.maxHp - next.enemy.hp, Math.round(next.enemy.maxHp * skill.power));
    next = log({ ...next, enemy: { ...next.enemy, hp: next.enemy.hp + healed, health: next.enemy.hp + healed } }, `${s.enemy.name} dùng ${skill.name}: hồi ${healed} máu.`, "enemy");
  }
  if (skill.status && skill.kind !== "buff") {
    const r = applyStatus(next.hero, { ...skill.status, source: "enemy", target: "hero" }, loadout.resist);
    next = { ...next, hero: r.target };
    next = log(next, r.applied ? `${skill.kind === "status" ? `${s.enemy.name} dùng ${skill.name}: ` : ""}Bạn ${statusName[skill.status.id]}.` : `Bạn kháng được ${skill.name}.`, r.applied ? "warn" : "status");
  }
  if (skill.kind === "buff" && skill.status) {
    next = { ...next, enemy: applyStatus(next.enemy, { ...skill.status, source: "enemy", target: "enemy" }).target };
    next = log(next, `${s.enemy.name} dùng ${skill.name}: ${statusName[skill.status.id]}.`, "enemy");
  }
  if (skill.tile) {
    next = { ...next, board: afflictTiles(rng, next.board, skill.tile.effect, skill.tile.count, skill.tile.turns), selection: [] };
    const what = skill.tile.effect === "locked" ? "khoá" : skill.tile.effect === "smashed" ? "đập vỡ" : "làm nhiễm độc";
    next = log(next, `${s.enemy.name} dùng ${skill.name}: ${what} ${skill.tile.count} ô chữ!`, "warn");
  }

  next = { ...next, enemy: afterAction(next.enemy, skill), lastEnemyAction: { skill: skill.name, damage, healed, skipped: false }, stats: { ...next.stats, damageTaken: next.stats.damageTaken + damage } };
  return next;
}

/** Boss đổi phase: thông báo và dùng kỹ năng mở phase (một lần). */
function checkPhase(s: BattleState): BattleState {
  const { enemy, entered } = updatePhase(s.enemy);
  if (!entered) return s;
  let next = log({ ...s, enemy }, `${enemy.name} chuyển sang giai đoạn "${entered.name}"!`, "warn");
  if (entered.onEnter) {
    const skill = skillOf(enemy, entered.onEnter);
    if (skill.kind === "heal") {
      const healed = Math.min(enemy.maxHp - enemy.hp, Math.round(enemy.maxHp * skill.power));
      next = log({ ...next, enemy: { ...next.enemy, hp: next.enemy.hp + healed, health: next.enemy.hp + healed } }, `${enemy.name} dùng ${skill.name}: hồi ${healed} máu.`, "enemy");
    } else if (skill.status && skill.kind === "buff") {
      next = log({ ...next, enemy: applyStatus(next.enemy, { ...skill.status, source: "enemy", target: "enemy" }).target }, `${enemy.name} dùng ${skill.name}: ${statusName[skill.status.id]}.`, "enemy");
    } else if (skill.status) {
      const r = applyStatus(next.hero, { ...skill.status, source: "enemy", target: "hero" }, loadoutOf(next).resist);
      next = log({ ...next, hero: r.target }, r.applied ? `${enemy.name} dùng ${skill.name}: bạn ${statusName[skill.status.id]}.` : `Bạn kháng được ${skill.name}.`, "warn");
    }
  }
  return next;
}

const toEnemyTurn = (s: BattleState): BattleState => enemyAct(go(s, "ENEMY_TURN"));

/* ------------------------------- Reducer ------------------------------- */

export function battleReducer(state: BattleState, action: BattleAction, dict: WordChecker): BattleState {
  if (TERMINAL_PHASES.has(state.phase)) return state;

  if (action.type === "ADVANCE") {
    if (action.seq !== state.seq) return state; // hẹn giờ cũ / gửi trùng: bỏ qua
    switch (state.phase) {
      case "VALIDATING_WORD":
        return go(resolveAttack(state), "PLAYER_ATTACK");
      case "PLAYER_ATTACK": {
        const s = checkPhase(state);
        if (s.enemy.hp <= 0) return log(go(s, "VICTORY"), `${s.enemy.name} đã bị đánh bại!`, "info");
        return toEnemyTurn(s);
      }
      case "ENEMY_TURN": {
        if (state.hero.hp <= 0) return log(go(state, "DEFEAT"), "Bạn đã gục ngã…", "warn");
        if (state.enemy.hp <= 0) return log(go(state, "VICTORY"), `${state.enemy.name} đã bị đánh bại!`, "info");
        const rng = { ...state.rng };
        const hero = tickStatuses(state.hero, "hero", loadoutOf(state).regen);
        const enemy = tickStatuses(state.enemy, "enemy");
        let s: BattleState = { ...state, rng, hero: hero.combatant, enemy: { ...enemy.combatant, health: enemy.combatant.hp }, board: tickTiles(rng, state.board, state.bias) };
        for (const e of [...hero.events, ...enemy.events]) {
          const who = e.side === "hero" ? "Bạn" : state.enemy.name;
          s = log(s, e.amount > 0 ? `${who} hồi ${e.amount} máu.` : `${who} mất ${-e.amount} máu vì ${e.status === "poison" ? "độc" : "bỏng"}.`, e.amount > 0 ? "heal" : "status");
        }
        return go(s, "STATUS_UPDATE");
      }
      case "STATUS_UPDATE": {
        if (state.enemy.hp <= 0) return log(go(state, "VICTORY"), `${state.enemy.name} gục vì hiệu ứng!`, "info");
        if (state.hero.hp <= 0) return log(go(state, "DEFEAT"), "Bạn đã gục ngã…", "warn");
        return go(checkPhase(state), "NEXT_TURN");
      }
      case "NEXT_TURN": {
        const rng = { ...state.rng };
        let s: BattleState = { ...state, rng, turn: state.turn + 1, selection: [], lastDamage: null };
        if (!isPlayable(s.board, dict)) {
          s = log({ ...s, board: scrambleBoard(rng, s.board, s.bias, dict) }, "Bảng không còn từ nào: tự động xáo lại (không mất lượt).", "info");
        }
        const skip = skipsTurn(s.hero);
        if (skip) {
          s = log({ ...s, hero: consumeSkip(s.hero, skip) }, `Bạn ${skip === "freeze" ? "bị đóng băng" : "bị choáng"} và mất lượt!`, "warn");
          return toEnemyTurn(s);
        }
        return go(s, "PLAYER_TURN");
      }
      default:
        return state;
    }
  }

  // các hành động của người chơi chỉ hợp lệ trong lượt người chơi
  if (state.phase !== "PLAYER_TURN") return state;

  switch (action.type) {
    case "TOGGLE_TILE": {
      const r = toggleTile(state.board, state.selection, action.tileId);
      if (!r.ok) return { ...state, message: { text: r.reason === "locked" ? "Ô này đang bị khoá." : r.reason === "damaged" ? "Ô này đã bị đập vỡ." : "Không chọn được ô này.", tone: "warn" } };
      return { ...state, selection: r.selection, message: null };
    }
    case "CLEAR":
      return { ...state, selection: [], message: null };
    case "SUBMIT":
      return onSubmit(state, dict);
    case "SCRAMBLE": {
      if (state.rules.includes("noScramble")) return { ...state, message: { text: "Màn này không cho xáo bảng.", tone: "warn" } };
      const rng = { ...state.rng };
      const s = log({ ...state, rng, board: scrambleBoard(rng, state.board, state.bias, dict), selection: [], message: null, hint: null }, "Bạn xáo lại bảng chữ (mất lượt).", "info");
      return toEnemyTurn(s);
    }
    case "USE_POTION": {
      const owned = state.potions[action.potion] ?? 0;
      const badTiles = state.board.some((t) => t.effects.length > 0);
      const check = canUsePotion(action.potion, owned, state.hero, badTiles);
      if (!check.ok) {
        const text = check.reason === "none" ? "Bạn không còn bình thuốc này." : check.reason === "fullHp" ? "Máu đang đầy." : "Không có hiệu ứng xấu nào để thanh tẩy.";
        return { ...state, message: { text, tone: "warn" } };
      }
      const { hero, healed } = drinkPotion(action.potion, state.hero, loadoutOf(state).potionPower);
      const rng = { ...state.rng };
      let s: BattleState = { ...state, rng, hero, potions: { ...state.potions, [action.potion]: owned - 1 }, message: null, stats: { ...state.stats, potionsUsed: state.stats.potionsUsed + 1 } };
      if (action.potion === "purify") s = { ...s, board: cleanseBoard(rng, s.board, s.bias), selection: [] };
      const text = action.potion === "health" ? `Health Potion hồi ${healed} máu.` : action.potion === "power" ? "Power Potion: 3 lượt tới mạnh thêm 40%." : "Purify Potion xoá mọi hiệu ứng xấu.";
      return log(s, text, action.potion === "health" ? "heal" : "status");
    }
    case "HINT": {
      if (state.hintsLeft <= 0) return { ...state, message: { text: "Đã hết lượt gợi ý trong trận này.", tone: "warn" } };
      const usable = state.board.filter((t) => !t.locked && !t.damaged);
      const word = bestWord(state.board, dict);
      if (!word) return { ...state, message: { text: "Không tìm thấy từ nào — hãy xáo bảng.", tone: "info" } };
      const idx = tilesFor(word, usable.map((t) => t.letter));
      const selection = idx ? idx.map((i) => usable[i].id) : [];
      return { ...state, hintsLeft: state.hintsLeft - 1, hint: word, selection, message: { text: `Gợi ý: ${word.toUpperCase()}`, tone: "info" } };
    }
    default:
      return state;
  }
}

/** Reducer dùng cho React useReducer (gắn từ điển). */
export const createBattleReducer = (dict: WordChecker) => (state: BattleState, action: BattleAction) => battleReducer(state, action, dict);

/** Kết quả trận (dùng cho phần thưởng, thành tích, học từ). */
export function battleOutcome(s: BattleState) {
  return { won: s.phase === "VICTORY", lost: s.phase === "DEFEAT", turns: s.turn, heroHp: s.hero.hp, potions: s.potions, stats: s.stats, enemy: s.setup.enemy };
}
