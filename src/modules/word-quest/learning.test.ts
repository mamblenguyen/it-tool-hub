import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WordInfo } from "./components/WordInfo";
import { difficultyOf, exampleOf, parseEntry, topicOf, vietnameseMeaning, vietnameseSenses, type WordEntry } from "./learning";

// Dữ liệu thật mà trình duyệt tải (public/games/word-quest/dictionary/definitions/<2 chữ cái>.json)
const DIR = path.resolve(__dirname, "../../../public/games/word-quest/dictionary");
// không có từ nào bắt đầu bằng tiền tố này → không có file (trình duyệt nhận 404 và coi như rỗng)
const shard = (prefix: string): Record<string, never> => {
  try {
    return JSON.parse(readFileSync(path.join(DIR, "definitions", `${prefix}.json`), "utf8"));
  } catch {
    return {};
  }
};
const entry = (word: string): WordEntry | undefined => {
  const raw = shard(word.slice(0, 2))[word];
  return raw ? parseEntry(raw) : undefined;
};

describe("offline dictionary data", () => {
  it("records its sources, licenses and coverage", () => {
    const meta = JSON.parse(readFileSync(path.join(DIR, "meta.json"), "utf8"));
    expect(meta.withVietnameseMeaning).toBeGreaterThan(60_000);
    expect(meta.withExample).toBeGreaterThan(20_000);
    expect(meta.sources.map((s: { license: string }) => s.license).join(" ")).toMatch(/CC BY-SA 4\.0/);
    expect(readFileSync(path.join(DIR, "LICENSE-Wiktionary.txt"), "utf8")).toMatch(/CC BY-SA 4\.0/);
    expect(readFileSync(path.join(DIR, "LICENSE-WordNet.txt"), "utf8")).toMatch(/Princeton/);
  });

  it("gives a Vietnamese meaning, IPA and an example with its translation", () => {
    const sea = entry("sea")!;
    expect(vietnameseMeaning(sea)).toMatch(/^Biển/);
    expect(sea.ipa).toBe("/siː/");
    expect(exampleOf(sea)).toEqual({ en: "by sea", vi: "bằng đường biển" });
    expect(topicOf(sea)).toBeTruthy();
  });

  it("puts the most common part of speech first (brave → adjective 'can đảm' before noun)", () => {
    const brave = entry("brave")!;
    expect(vietnameseSenses(brave)[0].pos).toBe("Tính từ");
    expect(vietnameseMeaning(brave)).toMatch(/can đảm/);
  });

  it("falls back to the WordNet English example when Wiktionary has none", () => {
    const brave = entry("brave")!;
    expect(brave.vi.every((s) => s.examples.length === 0)).toBe(true);
    const ex = exampleOf(brave)!;
    expect(ex.vi).toBeNull();
    expect(ex.en.toLowerCase()).toContain("brave");
  });

  it("never invents data: unknown words have no entry, and the card says so", () => {
    expect(entry("zzzq" as string)).toBeUndefined();
    expect(vietnameseMeaning(undefined)).toBeNull();
    expect(exampleOf(undefined)).toBeNull();
    expect(difficultyOf("xyzzy", undefined)).toBe("hard");
    expect(renderToString(createElement(WordInfo, { word: "xyzzy", entry: undefined, loaded: true }))).toContain("Chưa có nghĩa");
  });

  it("the word card shows the Vietnamese meaning, IPA and the example with its translation", () => {
    const html = renderToString(createElement(WordInfo, { word: "sea", entry: entry("sea"), loaded: true })).split("<!-- -->").join("");
    expect(html).toContain("Biển");
    expect(html).toContain("/siː/");
    expect(html).toContain("bằng đường biển");
    expect(html).toContain("<b>sea</b>");
  });
});
