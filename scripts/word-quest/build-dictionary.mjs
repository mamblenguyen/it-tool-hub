// Builds the offline dictionary of 365 Word Quest (public/games/word-quest/dictionary) from two openly licensed sources:
//
//   1. ENABLE word list (enable1.txt, public domain) → which words are valid in the game.
//      https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt
//   2. Princeton WordNet 3.0 database (WNdb-3.0.tar.gz, WordNet License) → meaning, part of speech, topic, frequency.
//      https://wordnetcode.princeton.edu/3.0/WNdb-3.0.tar.gz   (extract it; pass the "dict" folder)
//
//   node scripts/word-quest/build-dictionary.mjs <path/to/enable1.txt> <path/to/WordNet dict folder>
//
// Output (committed, served as static files, loaded lazily by the game):
//   public/games/word-quest/dictionary/words.txt              one lowercase word per line, 3–16 letters a–z
//   public/games/word-quest/dictionary/definitions/<a-z>.json  { word: [[pos, topic, freq, gloss], ...] } for words in both sources
//   public/games/word-quest/dictionary/meta.json               versions, counts, sources
//   public/games/word-quest/dictionary/LICENSE-WordNet.txt     the WordNet license (required when redistributing)
// See docs/word-quest/GAME_RULES.md § Dictionary for the update procedure.
import fs from "node:fs";
import path from "node:path";

const [enablePath, wordnetDir] = process.argv.slice(2);
if (!enablePath || !wordnetDir) {
  console.error("Usage: node scripts/word-quest/build-dictionary.mjs <enable1.txt> <WordNet dict folder>");
  process.exit(1);
}

const OUT = path.resolve("public/games/word-quest/dictionary");
const MIN = 3;
const MAX = 16;
const GLOSS_MAX = 180;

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
const words = fs
  .readFileSync(enablePath, "utf8")
  .split(/\r?\n/)
  .map((w) => w.trim().toLowerCase())
  .filter((w) => w.length >= MIN && w.length <= MAX && /^[a-z]+$/.test(w));
const valid = new Set(words);
const sorted = [...valid].sort();
if (sorted.length < 100_000) throw new Error(`ENABLE list looks wrong: only ${sorted.length} words`);

// ---------- 2. WordNet meanings ----------
const readLines = (file) => fs.readFileSync(path.join(wordnetDir, file), "latin1").split("\n").filter((l) => l && !l.startsWith("  "));
const defs = new Map(); // word -> [[pos, topic, freq, gloss]]
for (const [name, pos] of Object.entries(POS)) {
  const data = new Map();
  for (const line of readLines(`data.${name}`)) {
    const offset = line.slice(0, 8);
    const fields = line.split(" ");
    const lex = LEXNAMES[Number(fields[1])] ?? "";
    const bar = line.indexOf(" | ");
    let gloss = bar >= 0 ? line.slice(bar + 3).trim() : "";
    gloss = gloss.split(/;\s+"/)[0].replace(/\s+/g, " ").trim(); // keep the definition, drop the quoted examples
    if (gloss.length > GLOSS_MAX) gloss = `${gloss.slice(0, GLOSS_MAX - 1).trimEnd()}…`;
    data.set(offset, { lex, gloss });
  }
  for (const line of readLines(`index.${name}`)) {
    const f = line.trim().split(" ");
    const lemma = f[0];
    if (!/^[a-z]+$/.test(lemma) || !valid.has(lemma)) continue;
    const pCnt = Number(f[3]);
    const tagsenseCnt = Number(f[5 + pCnt]); // how often the word's senses were tagged in a corpus: a frequency hint
    const firstOffset = f[6 + pCnt];
    const entry = data.get(firstOffset);
    if (!entry?.gloss) continue;
    const list = defs.get(lemma) ?? [];
    list.push([pos, entry.lex.split(".")[1] ?? "", tagsenseCnt, entry.gloss]);
    defs.set(lemma, list);
  }
}

// ---------- 3. write ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "definitions"), { recursive: true });
fs.writeFileSync(path.join(OUT, "words.txt"), sorted.join("\n") + "\n");
let defined = 0;
for (const letter of "abcdefghijklmnopqrstuvwxyz") {
  const chunk = {};
  for (const [word, list] of [...defs].filter(([w]) => w[0] === letter).sort(([a], [b]) => a.localeCompare(b))) {
    // most frequent part of speech first
    chunk[word] = list.sort((a, b) => b[2] - a[2]);
    defined += 1;
  }
  fs.writeFileSync(path.join(OUT, "definitions", `${letter}.json`), JSON.stringify(chunk));
}
const license = fs
  .readFileSync(path.join(wordnetDir, "data.noun"), "latin1")
  .split("\n")
  .filter((l) => l.startsWith("  "))
  .map((l) => l.replace(/^\s+\d+\s?/, ""))
  .join("\n")
  .trim();
fs.writeFileSync(path.join(OUT, "LICENSE-WordNet.txt"), `${license}\n`);
const meta = {
  version: new Date().toISOString().slice(0, 10),
  words: sorted.length,
  definitions: defined,
  minLength: MIN,
  maxLength: MAX,
  sources: [
    { name: "ENABLE (Enhanced North American Benchmark Lexicon)", license: "Public domain", url: "https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt", use: "valid words" },
    { name: "Princeton WordNet 3.0", license: "WordNet License (see LICENSE-WordNet.txt)", url: "https://wordnet.princeton.edu/", use: "meanings, part of speech, topic, frequency" },
  ],
};
fs.writeFileSync(path.join(OUT, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
console.log(`words: ${sorted.length}, with meaning: ${defined} → ${OUT}`);
