import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BOARD_SIZE, VOWEL_RANGE, VOWELS } from "../config";
import type { LetterTile } from "../types";
import { SetDictionary, tilesFor } from "./dictionary";
import { createRng } from "./rng";
import {
  afflictTiles, bestWord, checkSelection, createBoard, isPlayable, makeTile, replaceTiles, scrambleBoard, selectTile, tickTiles, toggleTile, wordOf,
} from "./word-engine";

// Từ điển thật của game (ENABLE) — cùng file mà trình duyệt tải
const dict = new SetDictionary(readFileSync(path.resolve(__dirname, "../../../../public/games/word-quest/dictionary/words.txt"), "utf8").split("\n"));
const NO_BIAS = { vowelBias: 0, rareBias: 0 };
const board = (letters: string[]): LetterTile[] => {
  const rng = createRng(1);
  return letters.map((l) => makeTile(rng, l));
};
const ids = (b: LetterTile[], ...idx: number[]) => idx.map((i) => b[i].id);

describe("dictionary", () => {
  it("is the full offline word list, case-insensitive", () => {
    expect(dict.size).toBeGreaterThan(150_000);
    expect(dict.has("Cat")).toBe(true);
    expect(dict.has("QUIZ")).toBe(true);
    expect(dict.has("xqzt")).toBe(false);
    expect(dict.has("ab")).toBe(false); // dưới 3 chữ không có trong từ điển game
  });

  it("finds words buildable from tiles, honouring the Qu tile", () => {
    expect(dict.findWords(["c", "a", "t"], 10)).toEqual(expect.arrayContaining(["cat", "act"]));
    expect(dict.findWords(["qu", "i", "t"], 10)).toContain("quit");
    expect(dict.findWords(["q", "i", "t"], 10)).not.toContain("quit"); // q không đứng riêng
    expect(tilesFor("quit", ["t", "qu", "i"])).toEqual([1, 2, 0]);
  });
});

describe("letter board", () => {
  it("creates 16 tiles with unique ids, balanced vowels and a playable board", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = createBoard(createRng(seed), NO_BIAS, dict);
      expect(b).toHaveLength(BOARD_SIZE);
      expect(new Set(b.map((t) => t.id)).size).toBe(BOARD_SIZE);
      const vowels = b.filter((t) => VOWELS.has(t.letter)).length;
      expect(vowels).toBeGreaterThanOrEqual(VOWEL_RANGE.min - 1);
      expect(vowels).toBeLessThanOrEqual(VOWEL_RANGE.max);
      expect(isPlayable(b, dict)).toBe(true);
    }
  });

  it("separates normal tiers from the special Qu tile", () => {
    const b = board(["e", "b", "z", "qu"]);
    expect(b.map((t) => t.tier)).toEqual(["bronze", "silver", "gold", "special"]);
    expect(b[3].baseValue).toBeGreaterThan(b[2].baseValue);
  });
});

describe("selection", () => {
  const b = board(["c", "x", "x", "a", "x", "x", "x", "x", "x", "x", "x", "x", "x", "x", "x", "t"]);

  it("selects the right tile by id, in click order, even when not adjacent", () => {
    let sel: string[] = [];
    for (const i of [0, 3, 15]) {
      const r = selectTile(b, sel, b[i].id);
      expect(r.ok).toBe(true);
      if (r.ok) sel = r.selection;
    }
    expect(wordOf(sel.map((id) => b.find((t) => t.id === id)!))).toBe("cat");
  });

  it("never selects the same tile twice, and toggling deselects it", () => {
    const first = selectTile(b, [], b[0].id);
    expect(first.ok && selectTile(b, first.selection, b[0].id)).toEqual({ ok: false, reason: "duplicate" });
    const toggled = toggleTile(b, ids(b, 0, 3), b[0].id);
    expect(toggled).toEqual({ ok: true, selection: [b[3].id] });
  });

  it("refuses locked and smashed tiles", () => {
    const locked = afflictTiles(createRng(3), b, "locked", 16, 2);
    expect(selectTile(locked, [], locked[0].id)).toEqual({ ok: false, reason: "locked" });
    const smashed = afflictTiles(createRng(3), b, "smashed", 16, 2);
    expect(selectTile(smashed, [], smashed[0].id)).toEqual({ ok: false, reason: "damaged" });
  });
});

describe("submitting a word", () => {
  const b = board(["c", "a", "t", "s", "qu", "i", "z", "o", "d", "o", "g", "e", "r", "n", "l", "m"]);

  it("accepts a dictionary word and counts its letters", () => {
    const r = checkSelection(b, ids(b, 0, 1, 2, 3), dict);
    expect(r).toMatchObject({ ok: true, word: "cats", letters: 4 });
  });

  it("rejects words that are not in the dictionary", () => {
    expect(checkSelection(b, ids(b, 2, 0, 3), dict)).toMatchObject({ ok: false, reason: "notAWord" });
  });

  it("rejects words shorter than 3 letters, but Qu counts as two", () => {
    expect(checkSelection(b, ids(b, 1, 2), dict)).toMatchObject({ ok: false, reason: "tooShort" });
    expect(checkSelection(b, ids(b, 4, 5, 6), dict)).toMatchObject({ ok: true, word: "quiz", letters: 4 });
  });

  it("rejects a selection containing a locked tile", () => {
    const locked = b.map((t, i) => (i === 0 ? { ...t, locked: true } : t));
    expect(checkSelection(locked, ids(b, 0, 1, 2), dict)).toMatchObject({ ok: false, reason: "unusableTile" });
  });

  it("replaces used tiles in place with new tiles (new ids, gems attached)", () => {
    const used = ids(b, 0, 1, 2);
    const next = replaceTiles(createRng(9), b, used, NO_BIAS, ["emerald"]);
    expect(next).toHaveLength(16);
    expect(next.filter((t) => used.includes(t.id))).toHaveLength(0);
    expect(next.slice(3)).toEqual(b.slice(3));
    expect(next.filter((t) => t.gem === "emerald")).toHaveLength(1);
  });

  it("suggests the most valuable word on the board", () => {
    const word = bestWord(b, dict)!;
    expect(dict.has(word)).toBe(true);
    expect(word.length).toBeGreaterThanOrEqual(5);
  });
});

describe("scramble and tile effects", () => {
  it("scramble rerolls unlocked tiles, keeps locked ones and stays playable", () => {
    const b = afflictTiles(createRng(4), createBoard(createRng(4), NO_BIAS, dict), "locked", 2, 3);
    const lockedIds = b.filter((t) => t.locked).map((t) => t.id);
    const next = scrambleBoard(createRng(5), b, NO_BIAS, dict);
    expect(next.filter((t) => t.locked).map((t) => t.id)).toEqual(lockedIds);
    expect(next.filter((t) => !t.locked).every((t) => !b.some((o) => o.id === t.id))).toBe(true);
    expect(isPlayable(next, dict)).toBe(true);
  });

  it("locks expire, smashed tiles are replaced after their duration", () => {
    let b = afflictTiles(createRng(6), createBoard(createRng(6), NO_BIAS), "smashed", 2, 1);
    const smashed = b.filter((t) => t.damaged).map((t) => t.id);
    expect(smashed).toHaveLength(2);
    b = tickTiles(createRng(7), b, NO_BIAS);
    expect(b.some((t) => smashed.includes(t.id))).toBe(false);
    expect(b.every((t) => !t.damaged)).toBe(true);
  });
});
