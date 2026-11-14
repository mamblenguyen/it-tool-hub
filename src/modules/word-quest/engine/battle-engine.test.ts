import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LetterTile } from "../types";
import { battleReducer, startBattle, type BattleAction, type BattleSetup, type BattleState } from "./battle-engine";
import { SetDictionary } from "./dictionary";
import { createRng } from "./rng";
import { makeTile } from "./word-engine";

const dict = new SetDictionary(readFileSync(path.resolve(__dirname, "../../../../public/games/word-quest/dictionary/words.txt"), "utf8").split("\n"));

const setup = (over: Partial<BattleSetup> = {}): BattleSetup => ({
  seed: "test",
  hero: { name: "Hero", level: 5, maxHp: 100, attack: 14, defense: 3 },
  equipped: [null, null, null],
  potions: { health: 2, power: 1, purify: 1 },
  enemy: { archetypeId: "slime", rank: "normal", level: 1 },
  rules: [],
  modeId: "test",
  ...over,
});

const LETTERS = "gardenstoplicumb".split("");
const withBoard = (s: BattleState, letters = LETTERS): BattleState => {
  const rng = createRng(2);
  return { ...s, board: letters.map((l) => makeTile(rng, l)) };
};
const run = (s: BattleState, ...actions: BattleAction[]) => actions.reduce((acc, a) => battleReducer(acc, a, dict), s);
const advance = (s: BattleState) => battleReducer(s, { type: "ADVANCE", seq: s.seq }, dict);
/** Chạy hết các phase tự động cho tới khi tới lượt người chơi / kết thúc trận. */
const settle = (s: BattleState) => {
  let cur = s;
  for (let i = 0; i < 20 && cur.phase !== "PLAYER_TURN" && cur.phase !== "VICTORY" && cur.phase !== "DEFEAT"; i++) cur = advance(cur);
  return cur;
};
const spell = (s: BattleState, word: string) => {
  let cur = s;
  const used = new Set<string>();
  for (const ch of word) {
    const tile = cur.board.find((t) => t.letter === ch && !used.has(t.id))!;
    used.add(tile.id);
    cur = run(cur, { type: "TOGGLE_TILE", tileId: tile.id });
  }
  return cur;
};
const tile = (s: BattleState, letter: string): LetterTile => s.board.find((t) => t.letter === letter)!;

describe("battle engine", () => {
  it("one full turn: player word → enemy acts once → statuses → next player turn", () => {
    let s = withBoard(startBattle(setup({ enemy: { archetypeId: "golem", rank: "normal", level: 3 } }), dict));
    s = run(spell(s, "garden"), { type: "SUBMIT" });
    expect(s.phase).toBe("VALIDATING_WORD");
    s = advance(s);
    expect(s.phase).toBe("PLAYER_ATTACK");
    expect(s.lastDamage?.word).toBe("garden");
    expect(s.enemy.hp).toBe(s.enemy.maxHp - s.lastDamage!.finalDamage);
    s = advance(s);
    expect(s.phase).toBe("ENEMY_TURN");
    expect(s.lastEnemyAction?.skipped).toBe(false);
    expect(s.hero.hp).toBe(100 - s.lastEnemyAction!.damage);
    s = advance(s);
    expect(s.phase).toBe("STATUS_UPDATE");
    s = advance(s);
    expect(s.phase).toBe("NEXT_TURN");
    s = advance(s);
    expect(s.phase).toBe("PLAYER_TURN");
    expect(s.turn).toBe(2);
    // ô đã dùng đã được thay
    expect(s.board.filter((t) => "garden".includes(t.letter)).length).toBeLessThan(16);
  });

  it("ignores stale / duplicate ADVANCE: the enemy never counter-attacks twice", () => {
    let s = withBoard(startBattle(setup({ enemy: { archetypeId: "golem", rank: "normal", level: 3 } }), dict));
    s = advance(run(spell(s, "garden"), { type: "SUBMIT" }));
    const attackSeq = s.seq;
    s = advance(s); // → ENEMY_TURN (quái đánh)
    const hpAfterHit = s.hero.hp;
    const again = battleReducer(s, { type: "ADVANCE", seq: attackSeq }, dict); // hẹn giờ cũ gửi lại
    expect(again).toBe(s);
    expect(again.hero.hp).toBe(hpAfterHit);
    expect(s.enemy.actionCount).toBe(1);
  });

  it("player actions are refused outside the player's turn (no double submit, no potion mid-animation)", () => {
    let s = withBoard(startBattle(setup(), dict));
    s = run(spell(s, "garden"), { type: "SUBMIT" });
    const locked = run(s, { type: "SUBMIT" }, { type: "USE_POTION", potion: "health" }, { type: "SCRAMBLE" }, { type: "TOGGLE_TILE", tileId: s.board[15].id });
    expect(locked).toBe(s);
  });

  it("invalid words do not spend the turn", () => {
    const s = run(withBoard(startBattle(setup(), dict)), { type: "TOGGLE_TILE", tileId: "nope" });
    const bad = run(spell(s, "gdr"), { type: "SUBMIT" });
    expect(bad.phase).toBe("PLAYER_TURN");
    expect(bad.message?.tone).toBe("warn");
    const short = run(spell(s, "ga"), { type: "SUBMIT" });
    expect(short.message?.text).toMatch(/3 chữ/);
  });

  it("wins when the enemy reaches 0 HP and ignores everything afterwards", () => {
    let s = withBoard(startBattle(setup({ hero: { name: "H", level: 30, maxHp: 300, attack: 60, defense: 10 } }), dict));
    s = settle(advance(run(spell(s, "garden"), { type: "SUBMIT" })));
    expect(s.phase).toBe("VICTORY");
    const after = run(s, { type: "SUBMIT" }, { type: "SCRAMBLE" }, { type: "ADVANCE", seq: s.seq });
    expect(after).toBe(s);
  });

  it("loses when the hero reaches 0 HP", () => {
    let s = withBoard(startBattle(setup({ hero: { name: "H", level: 1, maxHp: 5, attack: 1, defense: 0 }, enemy: { archetypeId: "dragon", rank: "boss", level: 20 } }), dict));
    s = settle(run(s, { type: "SCRAMBLE" }));
    expect(s.phase).toBe("DEFEAT");
    expect(s.hero.hp).toBe(0);
  });

  it("scramble rerolls the board and costs the turn", () => {
    const s0 = withBoard(startBattle(setup({ enemy: { archetypeId: "golem", rank: "normal", level: 2 } }), dict));
    const s = run(s0, { type: "SCRAMBLE" });
    expect(s.phase).toBe("ENEMY_TURN");
    expect(s.board.every((t) => !s0.board.some((o) => o.id === t.id))).toBe(true);
    expect(run(withBoard(startBattle(setup({ rules: ["noScramble"] }), dict)), { type: "SCRAMBLE" }).phase).toBe("PLAYER_TURN");
  });

  it("potions: heal without losing the turn, never more than owned", () => {
    let s = withBoard(startBattle(setup({ potions: { health: 1, power: 0, purify: 0 } }), dict));
    expect(run(s, { type: "USE_POTION", potion: "health" }).message?.text).toMatch(/đầy/);
    s = { ...s, hero: { ...s.hero, hp: 30 } };
    s = run(s, { type: "USE_POTION", potion: "health" });
    expect(s.hero.hp).toBe(70);
    expect(s.potions.health).toBe(0);
    expect(s.phase).toBe("PLAYER_TURN");
    const again = run({ ...s, hero: { ...s.hero, hp: 30 } }, { type: "USE_POTION", potion: "health" });
    expect(again.hero.hp).toBe(30);
    expect(again.message?.text).toMatch(/không còn/);
  });

  it("status update: poison ticks at the end of the turn and expires", () => {
    let s = withBoard(startBattle(setup({ enemy: { archetypeId: "golem", rank: "normal", level: 1 } }), dict));
    s = { ...s, hero: { ...s.hero, statuses: [{ id: "poison", turns: 1, potency: 4, source: "enemy", target: "hero" }] } };
    s = run(s, { type: "SCRAMBLE" });
    const beforeTick = s.hero.hp;
    s = advance(s);
    expect(s.phase).toBe("STATUS_UPDATE");
    expect(s.hero.hp).toBe(beforeTick - 4);
    expect(s.hero.statuses.some((x) => x.id === "poison")).toBe(false);
  });

  it("a gem in the word applies its effect (sapphire freezes the enemy, who then skips its turn)", () => {
    // Grove Guardian: nhiều máu, không yếu băng → sống sót sau đòn và bị đóng băng
    let s = withBoard(startBattle(setup({ enemy: { archetypeId: "guardian", rank: "normal", level: 5 } }), dict));
    s = { ...s, board: s.board.map((t) => (t.letter === "g" ? { ...t, gem: "sapphire" } : t)) };
    s = advance(run(spell(s, "garden"), { type: "SUBMIT" }));
    expect(s.enemy.statuses.some((x) => x.id === "freeze")).toBe(true);
    s = advance(s);
    expect(s.lastEnemyAction?.skipped).toBe(true);
    expect(s.hero.hp).toBe(100);
  });

  it("plague tiles poison the hero when used; locked tiles cannot be picked", () => {
    let s = withBoard(startBattle(setup(), dict));
    const g = tile(s, "g");
    s = { ...s, board: s.board.map((t) => (t.id === g.id ? { ...t, effects: ["plague"], effectTurns: 3 } : t.letter === "m" ? { ...t, locked: true, effects: ["locked"], effectTurns: 2 } : t)) };
    expect(run(s, { type: "TOGGLE_TILE", tileId: tile(s, "m").id }).message?.text).toMatch(/khoá/);
    s = advance(run(spell(s, "garden"), { type: "SUBMIT" }));
    expect(s.hero.statuses.some((x) => x.id === "poison")).toBe(true);
  });

  it("is deterministic: same seed and inputs → same battle", () => {
    const play = () => settle(run(withBoard(startBattle(setup({ enemy: { archetypeId: "witch", rank: "elite", level: 4 } }), dict)), { type: "SCRAMBLE" }));
    expect(play().hero.hp).toBe(play().hero.hp);
    expect(play().board.map((t) => t.letter)).toEqual(play().board.map((t) => t.letter));
  });
});
