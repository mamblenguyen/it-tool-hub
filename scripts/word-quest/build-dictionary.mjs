// Builds the offline dictionary of 365 Word Quest (public/games/word-quest/dictionary) from three openly licensed sources:
//
//   1. ENABLE word list (enable1.txt, public domain) → which words are valid in the game.
//      https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt
//   2. Princeton WordNet 3.0 database (WNdb-3.0.tar.gz, WordNet License) → English meaning, part of speech, topic,
//      frequency, English example sentence.   https://wordnetcode.princeton.edu/3.0/WNdb-3.0.tar.gz (pass the "dict" folder)
//   3. Vietnamese Wiktionary, English entries (vi-extract.jsonl.gz, CC BY-SA 4.0, extracted by wiktextract / kaikki.org)
//      → Vietnamese meanings, Vietnamese part-of-speech label, IPA, example sentences with Vietnamese translation.
//      https://kaikki.org/dictionary/downloads/vi/vi-extract.jsonl.gz
//
//   node scripts/word-quest/build-dictionary.mjs <enable1.txt> <WordNet dict folder> <vi-extract.jsonl.gz>
//
// Output (committed, served as static files, loaded lazily by the game, sharded by the first TWO letters):
//   words.txt                    one lowercase word per line, 3–16 letters a–z
//   definitions/<ab>.json        { word: { en?: [[pos, topic, freq, gloss, example]], vi?: [[posLabel, [meanings], [[exampleEn, exampleVi]]]], ipa? } }
//   meta.json                    versions, counts, sources
//   LICENSE-WordNet.txt          WordNet license (required when redistributing)
//   LICENSE-Wiktionary.txt       attribution + CC BY-SA 4.0 notice for the Vietnamese data
// See docs/word-quest/GAME_RULES.md § Dictionary for the update procedure.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";

const [enablePath, wordnetDir, viExtractPath] = process.argv.slice(2);
if (!enablePath || !wordnetDir || !viExtractPath) {
  console.error("Usage: node scripts/word-quest/build-dictionary.mjs <enable1.txt> <WordNet dict folder> <vi-extract.jsonl.gz>");
  process.exit(1);
}

const OUT = path.resolve("public/games/word-quest/dictionary");
const MIN = 3;
const MAX = 16;
const GLOSS_MAX = 180;
const TEXT_MAX = 160;
const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

// WordNet lexicographer files (lexnames), fixed list of WordNet 3.0
const LEXNAMES = [
  "adj.all", "adj.pert", "adv.all", "noun.Tops", "noun.act", "noun.animal", "noun.artifact", "noun.attribute", "noun.body", "noun.cognition",
  "noun.communication", "noun.event", "noun.feeling", "noun.food", "noun.group", "noun.location", "noun.motive", "noun.object", "noun.person",
  "noun.phenomenon", "noun.plant", "noun.possession", "noun.process", "noun.quantity", "noun.relation", "noun.shape", "noun.state", "noun.substance",
  "noun.time", "verb.body", "verb.change", "verb.cognition", "verb.communication", "verb.competition", "verb.consumption", "verb.contact",
  "verb.creation", "verb.emotion", "verb.motion", "verb.perception", "verb.possession", "verb.social", "verb.stative", "verb.weather", "adj.ppl",
];
const POS = { noun: "n", verb: "v", adj: "a", adv: "r" };

// ---------- 1. valid words ----------
const valid = new Set(
  fs
    .readFileSync(enablePath, "utf8")
    .split(/\r?\n/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= MIN && w.length <= MAX && /^[a-z]+$/.test(w)),
);
const sorted = [...valid].sort();
if (sorted.length < 100_000) throw new Error(`ENABLE list looks wrong: only ${sorted.length} words`);

/** word → { en?, vi?, ipa? } */
const entries = new Map();
const entry = (w) => {
  let e = entries.get(w);
  if (!e) entries.set(w, (e = {}));
  return e;
};

// ---------- 2. WordNet: English meaning + example ----------
const readLines = (file) => fs.readFileSync(path.join(wordnetDir, file), "latin1").split("\n").filter((l) => l && !l.startsWith("  "));
for (const [name, pos] of Object.entries(POS)) {
  const data = new Map();
  for (const line of readLines(`data.${name}`)) {
    const fields = line.split(" ");
    const bar = line.indexOf(" | ");
    const full = bar >= 0 ? line.slice(bar + 3).trim() : "";
    const gloss = clip(full.split(/;\s+"/)[0].replace(/\s+/g, " ").trim(), GLOSS_MAX);
    const example = clip((/"([^"]{3,})"/.exec(full)?.[1] ?? "").replace(/\s+/g, " ").trim(), TEXT_MAX);
    data.set(line.slice(0, 8), { lex: LEXNAMES[Number(fields[1])] ?? "", gloss, example });
  }
  for (const line of readLines(`index.${name}`)) {
    const f = line.trim().split(" ");
    const lemma = f[0];
    if (!/^[a-z]+$/.test(lemma) || !valid.has(lemma)) continue;
    const pCnt = Number(f[3]);
    const tagsenseCnt = Number(f[5 + pCnt]);
    const offsets = f.slice(6 + pCnt);
    const first = data.get(offsets[0]);
    if (!first?.gloss) continue;
    // ví dụ: của nghĩa đầu tiên, nếu không có thì của nghĩa kế tiếp có ví dụ chứa đúng từ này
    const example = first.example || offsets.map((o) => data.get(o)?.example ?? "").find((ex) => new RegExp(`\\b${lemma}`, "i").test(ex)) || "";
    (entry(lemma).en ??= []).push([pos, first.lex.split(".")[1] ?? "", tagsenseCnt, first.gloss, example]);
  }
}
for (const e of entries.values()) e.en?.sort((a, b) => b[2] - a[2]);

// ---------- 3. Vietnamese Wiktionary: Vietnamese meaning + examples + IPA ----------
const cleanText = (s) => s.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
// bỏ dấu câu thừa ở đầu (", (văn học) ...") và dấu chấm cuối
const cleanMeaning = (s) => clip(cleanText(s).replace(/^[\s,;:.]+/, "").replace(/\.$/, ""), 140);
let viEntries = 0;
const rl = readline.createInterface({ input: fs.createReadStream(viExtractPath).pipe(zlib.createGunzip()), crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.includes('"lang_code": "en"') && !line.includes('"lang_code":"en"')) continue;
  let o;
  try {
    o = JSON.parse(line);
  } catch {
    continue;
  }
  if (o.lang_code !== "en" || typeof o.word !== "string") continue;
  // chỉ từ viết thường (bỏ tên riêng), có trong danh sách từ hợp lệ của game
  if (o.word !== o.word.toLowerCase() || !valid.has(o.word)) continue;
  const meanings = [];
  const examples = [];
  for (const sense of o.senses ?? []) {
    const glosses = (sense.glosses ?? []).filter((g) => typeof g === "string" && g.trim());
    const m = glosses.length ? cleanMeaning(glosses[glosses.length - 1]) : "";
    if (m && !meanings.includes(m) && meanings.length < 4) meanings.push(m);
    for (const ex of sense.examples ?? []) {
      if (examples.length >= 2 || typeof ex.text !== "string" || !ex.text.trim()) continue;
      examples.push([clip(cleanText(ex.text), TEXT_MAX), clip(cleanText(ex.translation ?? ""), TEXT_MAX)]);
    }
  }
  if (!meanings.length) continue;
  const e = entry(o.word);
  const label = typeof o.pos_title === "string" && o.pos_title ? o.pos_title : String(o.pos ?? "");
  (e.vi ??= []).push([label, meanings, examples]);
  const ipa = (o.sounds ?? []).find((s) => typeof s.ipa === "string" && s.ipa.startsWith("/"))?.ipa;
  if (ipa && !e.ipa) e.ipa = ipa;
  viEntries += 1;
}

// ---------- 4. write ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "definitions"), { recursive: true });
fs.writeFileSync(path.join(OUT, "words.txt"), sorted.join("\n") + "\n");
const shards = new Map();
for (const [word, e] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
  const key = word.slice(0, 2);
  if (!shards.has(key)) shards.set(key, {});
  shards.get(key)[word] = e;
}
for (const [key, chunk] of shards) fs.writeFileSync(path.join(OUT, "definitions", `${key}.json`), JSON.stringify(chunk));

const license = fs
  .readFileSync(path.join(wordnetDir, "data.noun"), "latin1")
  .split("\n")
  .filter((l) => l.startsWith("  "))
  .map((l) => l.replace(/^\s+\d+\s?/, ""))
  .join("\n")
  .trim();
fs.writeFileSync(path.join(OUT, "LICENSE-WordNet.txt"), `${license}\n`);
fs.writeFileSync(
  path.join(OUT, "LICENSE-Wiktionary.txt"),
  [
    "Vietnamese meanings, Vietnamese part-of-speech labels, IPA and example sentences (field \"vi\" and \"ipa\" in definitions/*.json)",
    "come from the English entries of the Vietnamese Wiktionary (https://vi.wiktionary.org), contributors of Wiktionary,",
    "as extracted by wiktextract (https://github.com/tatuylonen/wiktextract) and published by kaikki.org.",
    "",
    "License: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)",
    "https://creativecommons.org/licenses/by-sa/4.0/",
    "",
    "Changes: entries filtered to lowercase English words present in the game's word list; meanings, examples and",
    "translations trimmed (max 4 meanings, 2 examples per entry) and merged with WordNet data. This derived data file",
    "is distributed under the same CC BY-SA 4.0 license.",
    "",
  ].join("\n"),
);
let withVi = 0;
let withEn = 0;
let withExample = 0;
for (const e of entries.values()) {
  if (e.vi) withVi += 1;
  if (e.en) withEn += 1;
  if (e.vi?.some((v) => v[2].length) || e.en?.some((d) => d[4])) withExample += 1;
}
const meta = {
  version: new Date().toISOString().slice(0, 10),
  words: sorted.length,
  entries: entries.size,
  withEnglishMeaning: withEn,
  withVietnameseMeaning: withVi,
  withExample,
  shards: shards.size,
  minLength: MIN,
  maxLength: MAX,
  sources: [
    { name: "ENABLE (Enhanced North American Benchmark Lexicon)", license: "Public domain", url: "https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt", use: "valid words" },
    { name: "Princeton WordNet 3.0", license: "WordNet License (see LICENSE-WordNet.txt)", url: "https://wordnet.princeton.edu/", use: "English meaning, part of speech, topic, frequency, English examples" },
    { name: "Vietnamese Wiktionary (via wiktextract / kaikki.org)", license: "CC BY-SA 4.0 (see LICENSE-Wiktionary.txt)", url: "https://kaikki.org/dictionary/downloads/vi/vi-extract.jsonl.gz", use: "Vietnamese meaning, IPA, examples with Vietnamese translation" },
  ],
};
fs.writeFileSync(path.join(OUT, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
console.log(`words: ${sorted.length}, entries: ${entries.size} (en ${withEn}, vi ${withVi} from ${viEntries} Wiktionary entries, examples ${withExample}), shards: ${shards.size} → ${OUT}`);
