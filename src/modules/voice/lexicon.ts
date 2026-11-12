// Xử lý văn bản lẫn tiếng Anh cho tool Giọng nói. Thuần TypeScript, chạy được cả trên trình duyệt lẫn trong test.
//
// - Đọc văn bản (TTS): giọng tiếng Việt đánh vần từ tiếng Anh theo quy tắc tiếng Việt ("email" → "e-ma-il").
//   prepareSpeech() thay các từ có trong từ điển bằng cách đọc kiểu Việt ("i meo"), đánh vần chữ viết tắt
//   ("API" → "ây pi ai"), đánh dấu từ lạ chưa có trong từ điển, và (tùy chọn) tách riêng các câu hoàn toàn tiếng Anh
//   để đọc bằng giọng tiếng Anh.
// - Nhận dạng (STT): Whisper ở chế độ tiếng Việt hay viết từ tiếng Anh thành âm Việt ("đét lai").
//   correctTranscript() dùng chính từ điển theo chiều ngược lại để sửa về từ gốc ("deadline").

import { BUILTIN_LEXICON } from "./lexicon-data";

export type CustomEntry = { word: string; say: string; /** cụm nhận dạng hay nghe ra, ngăn bằng dấu phẩy */ heard?: string };

export type LexEntry = {
  /** các cách viết; cách đầu tiên dùng khi sửa kết quả nhận dạng */
  words: string[];
  say: string;
  /** cụm dùng để sửa kết quả nhận dạng */
  heard: string[];
  custom: boolean;
};

export type SpeechPart =
  | { kind: "text"; text: string }
  | { kind: "dict"; text: string; say: string; custom: boolean }
  | { kind: "acronym"; text: string; say: string }
  | { kind: "unknown"; text: string };

export type SpeechSegment = { lang: "vi" | "en"; source: string; parts: SpeechPart[]; spoken: string };

export type Correction = { from: string; to: string; count: number };

// ---------------------------------------------------------------- từ điển

const clean = (s: string) => s.trim().replace(/\s+/g, " ");
const list = (s: string | undefined) => (s ?? "").split(",").map(clean).filter(Boolean);

function parseBuiltin(): LexEntry[] {
  return BUILTIN_LEXICON.split("\n")
    .map((line) => line.split("|").map((c) => c.trim()))
    .filter((cols) => cols.length >= 2 && cols[0] && cols[1])
    .map(([words, say, heard]) => ({
      words: list(words),
      say: clean(say),
      heard: list(heard).map((h) => (h === "*" ? clean(say) : h)),
      custom: false,
    }));
}

const BUILTIN = parseBuiltin();
export const BUILTIN_COUNT = BUILTIN.length;

export function builtinEntries(): readonly LexEntry[] {
  return BUILTIN;
}

/** Từ điển dùng thật: từ của người dùng đứng trước nên ghi đè được từ có sẵn. */
export function buildLexicon(custom: readonly CustomEntry[]): LexEntry[] {
  const mine: LexEntry[] = custom
    .filter((c) => clean(c.word) && clean(c.say))
    .map((c) => ({ words: [clean(c.word)], say: clean(c.say), heard: [clean(c.say), ...list(c.heard)], custom: true }));
  const taken = new Set(mine.map((e) => e.words[0].toLowerCase()));
  return [...mine, ...BUILTIN.filter((e) => !e.words.some((w) => taken.has(w.toLowerCase())))];
}

// ---------------------------------------------------------------- tiếng Việt hay tiếng Anh?

/** Bỏ dấu thanh nhưng giữ chữ ă â ê ô ơ ư đ */
const stripTones = (s: string) => s.normalize("NFD").replace(/[̣̀́̃̉]/g, "").normalize("NFC");
/** Bỏ toàn bộ dấu: "Đét lai" → "Det lai" */
export const stripAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");

const HAS_VI_MARK = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const SYLLABLE = /^(ngh|ng|gh|gi|kh|nh|ph|qu|th|tr|ch|b|c|d|đ|g|h|k|l|m|n|p|r|s|t|v|x)?([aăâeêioôơuưy]{1,3})(ch|nh|ng|c|m|n|p|t)?$/;

/** "tim", "meo", "chuyen" là âm tiết tiếng Việt (kể cả khi gõ không dấu); "email", "server", "file" thì không. */
export function isVietnameseSyllable(word: string): boolean {
  const w = stripTones(word.toLowerCase());
  const m = SYLLABLE.exec(w);
  if (!m) return false;
  const [, initial = "", vowels] = m;
  const front = /^[eêiy]/.test(vowels);
  if (initial === "c" && front) return false; // tiếng Việt viết "ke", "ki", không viết "ce", "ci"
  if (initial === "k" && !front) return false;
  if ((initial === "gh" || initial === "ngh") && !front) return false;
  return true;
}

/** Từ trông như tiếng nước ngoài: không dấu và không phải âm tiết tiếng Việt hợp lệ. */
export function looksForeign(word: string): boolean {
  if (word.length < 2 || /\d/.test(word) || HAS_VI_MARK.test(word)) return false;
  return !isVietnameseSyllable(word);
}

const EN_STOPWORDS = new Set(
  "the is are was were this that these those with for you your we our they their have has had will would can could should of and what how why when where which who please not be been its from about there here just if or but all any some does did don't can't it's i'm we're you're".split(" "),
);

/** Cả câu là tiếng Anh (để đọc bằng giọng tiếng Anh). Câu có dấu tiếng Việt không bao giờ tính là tiếng Anh. */
export function isEnglishSentence(sentence: string): boolean {
  if (HAS_VI_MARK.test(sentence)) return false;
  const words = sentence.match(/[\p{L}']+/gu) ?? [];
  if (words.length < 3) return false;
  let stop = 0;
  let foreign = 0;
  for (const w of words) {
    const lower = w.toLowerCase();
    if (EN_STOPWORDS.has(lower) || w === "I") stop++;
    else if (looksForeign(w)) foreign++;
  }
  return stop >= 1 && (stop + foreign) / words.length >= 0.5;
}

// ---------------------------------------------------------------- đọc văn bản (TTS)

const LETTERS: Record<string, string> = {
  A: "ây", B: "bi", C: "xi", D: "đi", E: "i", F: "ép", G: "gi", H: "ét chờ", I: "ai", J: "giây", K: "cây", L: "eo", M: "em",
  N: "en", O: "âu", P: "pi", Q: "kiu", R: "a", S: "ét", T: "ti", U: "du", V: "vi", W: "đáp bờ liu", X: "ích", Y: "oai", Z: "dét",
};
const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

/** "API" → "ây pi ai", "B2B" → "bi hai bi" */
export function spellAcronym(word: string): string {
  return [...word.toUpperCase()].map((c) => LETTERS[c] ?? (/\d/.test(c) ? DIGITS[Number(c)] : c)).join(" ");
}

const isAcronym = (w: string) => /^[A-Z][A-Z0-9]{1,5}$/.test(w) && (w.match(/[A-Z]/g)?.length ?? 0) >= 2;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NOT_WORD_BEFORE = "(?<![\\p{L}\\p{N}])";
const NOT_WORD_AFTER = "(?![\\p{L}\\p{N}])";

type Matcher = { exact: Map<string, LexEntry>; loose: Map<string, LexEntry>; token: RegExp };

const matchers = new WeakMap<readonly LexEntry[], Matcher>();

function matcherFor(lexicon: readonly LexEntry[]): Matcher {
  const cached = matchers.get(lexicon);
  if (cached) return cached;
  const exact = new Map<string, LexEntry>();
  const loose = new Map<string, LexEntry>();
  const phrases: string[] = [];
  for (const e of lexicon) {
    for (const w of e.words) {
      // chữ viết tắt toàn chữ HOA chỉ khớp khi viết hoa ("AI" ≠ "ai" = ai đó)
      if (/^[A-Z0-9]+$/.test(w) && w.length <= 6) {
        if (!exact.has(w)) exact.set(w, e);
        continue;
      }
      const key = w.toLowerCase();
      if (!loose.has(key)) loose.set(key, e);
      if (/[^\p{L}\p{N}]/u.test(w)) phrases.push(w);
    }
  }
  phrases.sort((a, b) => b.length - a.length);
  const phrase = phrases.length ? `${NOT_WORD_BEFORE}(?:${phrases.map(escapeRe).join("|")})${NOT_WORD_AFTER}|` : "";
  const m: Matcher = { exact, loose, token: new RegExp(`${phrase}[\\p{L}\\p{N}]+`, "giu") };
  matchers.set(lexicon, m);
  return m;
}

function lookup(m: Matcher, w: string): LexEntry | undefined {
  const exact = m.exact.get(w);
  if (exact) return exact;
  const lower = w.toLowerCase();
  const hit = m.loose.get(lower);
  if (hit) return hit;
  // số nhiều đơn giản: emails, files, meetings
  if (lower.length > 3 && lower.endsWith("s")) return m.loose.get(lower.slice(0, -1)) ?? (lower.endsWith("es") ? m.loose.get(lower.slice(0, -2)) : undefined);
  return undefined;
}

/** Chuyển một câu sang dạng giọng tiếng Việt đọc được, kèm thông tin từng phần để hiển thị "xem trước cách đọc". */
export function vietnamize(sentence: string, lexicon: readonly LexEntry[]): SpeechPart[] {
  const m = matcherFor(lexicon);
  const letters = sentence.match(/\p{L}/gu) ?? [];
  // câu VIẾT HOA TOÀN BỘ (tiêu đề): "CONG TY" không phải chữ viết tắt
  const shouting = letters.length >= 8 && letters.filter((c) => c !== c.toLowerCase()).length / letters.length > 0.6;
  const parts: SpeechPart[] = [];
  let last = 0;
  const push = (p: SpeechPart) => {
    const prev = parts[parts.length - 1];
    if (p.kind === "text" && prev?.kind === "text") prev.text += p.text;
    else parts.push(p);
  };
  m.token.lastIndex = 0;
  for (let hit = m.token.exec(sentence); hit; hit = m.token.exec(sentence)) {
    const w = hit[0];
    if (hit.index > last) push({ kind: "text", text: sentence.slice(last, hit.index) });
    last = hit.index + w.length;
    const entry = lookup(m, w);
    if (entry) push({ kind: "dict", text: w, say: entry.say, custom: entry.custom });
    else if (isAcronym(w) && !(shouting && isVietnameseSyllable(w))) push({ kind: "acronym", text: w, say: spellAcronym(w) });
    else if (looksForeign(w)) push({ kind: "unknown", text: w });
    else push({ kind: "text", text: w });
  }
  if (last < sentence.length) push({ kind: "text", text: sentence.slice(last) });
  return parts;
}

export const spokenText = (parts: readonly SpeechPart[]) => parts.map((p) => ("say" in p ? p.say : p.text)).join("");

/**
 * Chuẩn bị văn bản để đọc: chia theo câu (`pieces`), phiên âm từng câu.
 * `english`: câu hoàn toàn tiếng Anh được giữ nguyên và đánh dấu `lang: "en"` để đọc bằng giọng tiếng Anh.
 */
export function prepareSpeech(pieces: readonly string[], lexicon: readonly LexEntry[], opts: { english: boolean }): SpeechSegment[] {
  return pieces.map((source) => {
    if (opts.english && isEnglishSentence(source)) return { lang: "en", source, parts: [{ kind: "text", text: source }], spoken: source };
    const parts = vietnamize(source, lexicon);
    return { lang: "vi", source, parts, spoken: spokenText(parts) };
  });
}

// ---------------------------------------------------------------- nhận dạng giọng nói (STT)

const VARIANTS: Record<string, string> = {
  a: "aàáảãạăằắẳẵặâầấẩẫậ",
  e: "eèéẻẽẹêềếểễệ",
  i: "iìíỉĩị",
  o: "oòóỏõọôồốổỗộơờớởỡợ",
  u: "uùúủũụưừứửữự",
  y: "yỳýỷỹỵ",
  d: "dđ",
};

/** Khóa so khớp: bỏ dấu, chữ thường, gạch nối = khoảng trắng */
const heardKey = (s: string) => stripAccents(s).toLowerCase().replace(/[\s-]+/g, " ").trim();

/** Regex khớp một cụm bất kể dấu thanh / gạch nối: "đét lai" khớp "Đét-lại", "det lai"... */
function looseSyllables(form: string): string {
  return heardKey(form)
    .split(" ")
    .map((syl) => [...syl].map((c) => (VARIANTS[c] ? `[${VARIANTS[c]}]` : escapeRe(c))).join(""))
    .join("[\\s-]+");
}

type Corrector = { re: RegExp | null; byKey: Map<string, string> };
const correctors = new WeakMap<readonly LexEntry[], Corrector>();

function correctorFor(lexicon: readonly LexEntry[]): Corrector {
  const cached = correctors.get(lexicon);
  if (cached) return cached;
  const byKey = new Map<string, string>();
  for (const e of lexicon) {
    for (const form of e.heard) {
      const key = heardKey(form);
      // cụm 1 âm tiết của từ điển có sẵn quá dễ trùng tiếng Việt thật → bỏ; từ của người dùng thì tin người dùng
      if (!key || (!e.custom && !key.includes(" "))) continue;
      if (!byKey.has(key)) byKey.set(key, e.words[0]);
    }
  }
  const forms = [...byKey.keys()].sort((a, b) => b.length - a.length);
  const re = forms.length ? new RegExp(`${NOT_WORD_BEFORE}(?:${forms.map(looseSyllables).join("|")})${NOT_WORD_AFTER}`, "giu") : null;
  const c = { re, byKey };
  correctors.set(lexicon, c);
  return c;
}

/** Sửa từ tiếng Anh bị nhận dạng thành âm Việt: "gửi i meo trước đét lai" → "gửi email trước deadline". */
export function correctTranscript(text: string, lexicon: readonly LexEntry[]): { text: string; corrections: Correction[] } {
  const { re, byKey } = correctorFor(lexicon);
  if (!re || !text) return { text, corrections: [] };
  const found = new Map<string, Correction>();
  const out = text.replace(re, (match) => {
    const to = byKey.get(heardKey(match));
    if (!to) return match;
    const k = `${match.toLowerCase()}→${to}`;
    const c = found.get(k);
    if (c) c.count++;
    else found.set(k, { from: match, to, count: 1 });
    return to;
  });
  return { text: out, corrections: [...found.values()] };
}
