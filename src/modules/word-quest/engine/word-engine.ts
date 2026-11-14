// Word engine: bảng chữ 4 × 4, chọn / bỏ chọn ô, ghép và kiểm tra từ, thay ô đã dùng, xáo bảng.
// Thuần TypeScript, không React. Mọi hàm trả về dữ liệu mới (không sửa đầu vào), riêng `rng` được dùng như bộ đếm.
import { BOARD_SIZE, LETTER_TIER, LETTER_WEIGHTS, MAX_SAME_LETTER, MIN_WORD_LETTERS, TIER_VALUE, VOWEL_RANGE, VOWELS } from "../config";
import { GEMS } from "../data/gems";
import type { GemId, LetterTile, SpecialRule } from "../types";
import type { WordChecker } from "./dictionary";
import { nextFloat, nextInt, pickWeighted, shuffle, type Rng } from "./rng";

export type BoardBias = { vowelBias: number; rareBias: number };

let tileCounter = 0;
/** ID duy nhất cho mỗi ô (tránh lỗi khi có nhiều ô cùng chữ). */
const newId = (rng: Rng) => `t${(++tileCounter).toString(36)}${nextInt(rng, 1e6).toString(36)}`;

export function makeTile(rng: Rng, letter: string, gem: GemId | null = null): LetterTile {
  const tier = LETTER_TIER[letter];
  return { id: newId(rng), letter, tier, baseValue: TIER_VALUE[tier], gem, effects: [], locked: false, damaged: false, effectTurns: 0 };
}

/** Giá trị một ô khi tính sát thương (thêm giá trị ngọc). */
export const tileValue = (tile: LetterTile) => tile.baseValue + (tile.gem ? GEMS[tile.gem].bonusValue : 0);
/** Số chữ cái của ô ("qu" = 2). */
export const tileLetters = (tile: LetterTile) => tile.letter.length;
export const isUsable = (tile: LetterTile) => !tile.locked && !tile.damaged;
const isVowel = (tile: LetterTile) => VOWELS.has(tile.letter);

function weights(bias: BoardBias) {
  const w: Record<string, number> = { ...LETTER_WEIGHTS };
  for (const v of VOWELS) w[v] *= 1 + bias.vowelBias;
  for (const r of ["j", "x", "z", "qu", "k", "v"]) w[r] *= 1 + bias.rareBias;
  return w;
}

export function biasFor(rules: readonly SpecialRule[], base: BoardBias = { vowelBias: 0, rareBias: 0 }): BoardBias {
  return {
    vowelBias: base.vowelBias + (rules.includes("extraVowels") ? 0.35 : 0) - (rules.includes("scarceVowels") ? 0.3 : 0),
    rareBias: base.rareBias + (rules.includes("rareLetters") ? 1.5 : 0),
  };
}

/** Rút một chữ mới, giữ số nguyên âm trong khoảng cho phép và không quá MAX_SAME_LETTER ô trùng chữ. */
function drawLetter(rng: Rng, board: readonly LetterTile[], bias: BoardBias): string {
  const vowels = board.filter(isVowel).length;
  const w = weights(bias);
  for (let attempt = 0; attempt < 30; attempt++) {
    const letter = pickWeighted(rng, w);
    const vowel = VOWELS.has(letter);
    if (vowel && vowels >= VOWEL_RANGE.max) continue;
    if (!vowel && vowels < VOWEL_RANGE.min && board.length >= BOARD_SIZE - (VOWEL_RANGE.min - vowels)) continue;
    if (board.filter((t) => t.letter === letter).length >= MAX_SAME_LETTER) continue;
    if (letter === "qu" && board.some((t) => t.letter === "qu")) continue;
    return letter;
  }
  return vowels < VOWEL_RANGE.min ? "e" : "t";
}

/** Bảng có thể chơi: có ít nhất một từ hợp lệ từ các ô dùng được. */
export function isPlayable(board: readonly LetterTile[], dict: WordChecker) {
  return dict.findWords(board.filter(isUsable).map((t) => t.letter), 1).length > 0;
}

/** Tạo bảng mới 16 ô (đảm bảo chơi được nếu có từ điển). */
export function createBoard(rng: Rng, bias: BoardBias, dict?: WordChecker): LetterTile[] {
  for (let attempt = 0; attempt < 12; attempt++) {
    const board: LetterTile[] = [];
    while (board.length < BOARD_SIZE) board.push(makeTile(rng, drawLetter(rng, board, bias)));
    if (!dict || isPlayable(board, dict)) return board;
  }
  return fallbackBoard(rng);
}

/** Bảng dự phòng luôn chơi được (rất hiếm khi cần). */
function fallbackBoard(rng: Rng) {
  return shuffle(rng, "tearsonlidcumbgh".split("")).map((l) => makeTile(rng, l));
}

/** Thay các ô theo id bằng chữ mới (giữ vị trí); `gems` gắn ngọc vào một số ô mới. */
export function replaceTiles(rng: Rng, board: readonly LetterTile[], ids: readonly string[], bias: BoardBias, gems: GemId[] = []): LetterTile[] {
  const out = board.map((t) => ({ ...t }));
  const queue = [...gems];
  for (let i = 0; i < out.length; i++) {
    if (!ids.includes(out[i].id)) continue;
    const others = out.filter((_, k) => k !== i);
    out[i] = makeTile(rng, drawLetter(rng, others, bias), queue.shift() ?? null);
  }
  return out;
}

/** Xáo bảng: thay mọi ô không bị khoá bằng chữ mới, giữ ngọc (ngọc chuyển sang ô mới ở vị trí ngẫu nhiên). */
export function scrambleBoard(rng: Rng, board: readonly LetterTile[], bias: BoardBias, dict?: WordChecker): LetterTile[] {
  for (let attempt = 0; attempt < 12; attempt++) {
    const gems = board.filter((t) => t.gem && !t.locked).map((t) => t.gem!);
    const ids = board.filter((t) => !t.locked).map((t) => t.id);
    const next = replaceTiles(rng, board, ids, bias, shuffle(rng, gems));
    if (!dict || isPlayable(next, dict)) return next;
  }
  // không tìm được bảng chơi được sau nhiều lần (cực hiếm): xáo lần cuối, không kiểm tra
  return replaceTiles(rng, board, board.filter((t) => !t.locked).map((t) => t.id), bias);
}

/* ------------------------------- Chọn ô ------------------------------- */

export type SelectionResult = { ok: true; selection: string[] } | { ok: false; reason: "locked" | "damaged" | "missing" | "duplicate" };

/** Chọn ô: ô bất kỳ (không cần liền kề), mỗi ô một lần, thứ tự chọn = thứ tự chữ. */
export function selectTile(board: readonly LetterTile[], selection: readonly string[], tileId: string): SelectionResult {
  const tile = board.find((t) => t.id === tileId);
  if (!tile) return { ok: false, reason: "missing" };
  if (tile.locked) return { ok: false, reason: "locked" };
  if (tile.damaged) return { ok: false, reason: "damaged" };
  if (selection.includes(tileId)) return { ok: false, reason: "duplicate" };
  return { ok: true, selection: [...selection, tileId] };
}

/** Bỏ chọn một ô (các ô khác giữ nguyên thứ tự). */
export const deselectTile = (selection: readonly string[], tileId: string) => selection.filter((id) => id !== tileId);

/** Bấm vào ô: chưa chọn → chọn; đã chọn → bỏ chọn. */
export function toggleTile(board: readonly LetterTile[], selection: readonly string[], tileId: string): SelectionResult {
  if (selection.includes(tileId)) return { ok: true, selection: deselectTile(selection, tileId) };
  return selectTile(board, selection, tileId);
}

export const selectedTiles = (board: readonly LetterTile[], selection: readonly string[]) =>
  selection.map((id) => board.find((t) => t.id === id)).filter((t): t is LetterTile => !!t);

export const wordOf = (tiles: readonly LetterTile[]) => tiles.map((t) => t.letter).join("");
export const letterCount = (tiles: readonly LetterTile[]) => tiles.reduce((n, t) => n + tileLetters(t), 0);

export type WordCheck =
  | { ok: true; word: string; tiles: LetterTile[]; letters: number }
  | { ok: false; reason: "tooShort" | "notAWord" | "unusableTile"; word: string };

/** Kiểm tra lựa chọn hiện tại có tạo thành từ hợp lệ không. */
export function checkSelection(board: readonly LetterTile[], selection: readonly string[], dict: WordChecker): WordCheck {
  const tiles = selectedTiles(board, selection);
  const word = wordOf(tiles);
  if (tiles.length !== selection.length || tiles.some((t) => !isUsable(t))) return { ok: false, reason: "unusableTile", word };
  const letters = letterCount(tiles);
  if (letters < MIN_WORD_LETTERS) return { ok: false, reason: "tooShort", word };
  if (!dict.has(word)) return { ok: false, reason: "notAWord", word };
  return { ok: true, word, tiles, letters };
}

/** Gợi ý: từ có giá trị cao nhất ghép được từ bảng (dùng cho vật phẩm Scholar's Lens và chế độ học). */
export function bestWord(board: readonly LetterTile[], dict: WordChecker): string | null {
  const usable = board.filter(isUsable);
  const candidates = dict.findWords(usable.map((t) => t.letter), 40);
  let best: { word: string; score: number } | null = null;
  for (const word of candidates) {
    const score = word.split("").reduce((s, ch) => s + (TIER_VALUE[LETTER_TIER[ch] ?? "bronze"] ?? 1), 0) * (1 + 0.35 * (word.length - 3));
    if (!best || score > best.score) best = { word, score };
  }
  return best?.word ?? null;
}

/** Áp hiệu ứng lên ngẫu nhiên `count` ô dùng được (khoá / vỡ / nhiễm độc). */
export function afflictTiles(rng: Rng, board: readonly LetterTile[], effect: "locked" | "smashed" | "plague", count: number, turns: number): LetterTile[] {
  const candidates = shuffle(rng, board.filter((t) => isUsable(t) && !t.effects.includes("plague")).map((t) => t.id)).slice(0, count);
  return board.map((t) => {
    if (!candidates.includes(t.id)) return t;
    if (effect === "locked") return { ...t, locked: true, effects: [...t.effects, "locked"], effectTurns: Math.max(t.effectTurns, turns) };
    if (effect === "smashed") return { ...t, damaged: true, gem: null, effects: [...t.effects, "smashed"], effectTurns: Math.max(t.effectTurns, turns) };
    return { ...t, effects: [...t.effects, "plague"], effectTurns: Math.max(t.effectTurns, turns) };
  });
}

/** Cuối lượt: giảm thời gian hiệu ứng ô; hết hạn thì gỡ khoá, ô vỡ được thay chữ mới, ô nhiễm độc được làm sạch. */
export function tickTiles(rng: Rng, board: readonly LetterTile[], bias: BoardBias): LetterTile[] {
  const repaired: string[] = [];
  const next = board.map((t) => {
    if (!t.effects.length) return t;
    const turns = t.effectTurns - 1;
    if (turns > 0) return { ...t, effectTurns: turns };
    if (t.damaged) repaired.push(t.id);
    return { ...t, locked: false, damaged: false, effects: [], effectTurns: 0 };
  });
  return repaired.length ? replaceTiles(rng, next, repaired, bias) : next;
}

/** Làm sạch bảng (Purify / Crystal): gỡ mọi hiệu ứng, ô vỡ được thay mới. */
export function cleanseBoard(rng: Rng, board: readonly LetterTile[], bias: BoardBias): LetterTile[] {
  const broken = board.filter((t) => t.damaged).map((t) => t.id);
  const clean = board.map((t) => (t.effects.length ? { ...t, locked: false, damaged: false, effects: [], effectTurns: 0 } : t));
  return broken.length ? replaceTiles(rng, clean, broken, bias) : clean;
}

/** Áp luật đặc biệt lúc bắt đầu trận. */
export function applyStartRules(rng: Rng, board: LetterTile[], rules: readonly SpecialRule[]): LetterTile[] {
  let out = board;
  if (rules.includes("lockedStart")) out = afflictTiles(rng, out, "locked", 2, 2);
  if (rules.includes("plagueStart")) out = afflictTiles(rng, out, "plague", 2, 3);
  if (rules.includes("gemStart")) {
    const i = nextInt(rng, out.length);
    out = out.map((t, k) => (k === i && isUsable(t) ? { ...t, gem: nextFloat(rng) < 0.5 ? "emerald" : "amethyst" } : t));
  }
  return out;
}
