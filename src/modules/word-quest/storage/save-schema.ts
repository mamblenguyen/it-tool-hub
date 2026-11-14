// Cấu trúc bản lưu của 365 Word Quest (có phiên bản), kiểm tra bằng zod, migration giữa các phiên bản.
//   v1: tiến trình, túi đồ, chiến dịch, thành tích, cài đặt, thống kê.
//   v2: thêm chế độ phụ (modes) và sổ từ vựng có danh sách "chưa biết" / "đã thuộc" (learning).
import { z } from "zod";
import { STARTING_POTIONS, TREASURE_SLOTS } from "../config";

export const SAVE_VERSION = 2;

const potions = z.object({ health: z.number().int().min(0), power: z.number().int().min(0), purify: z.number().int().min(0) });

const wordEntry = z.object({ count: z.number().int().min(1), first: z.string(), last: z.string(), best: z.number().min(0) });

export const saveSchema = z.object({
  version: z.literal(SAVE_VERSION),
  savedAt: z.string(),
  player: z.object({ name: z.string(), level: z.number().int().min(1), exp: z.number().int().min(0), gold: z.number().int().min(0) }),
  inventory: z.object({
    treasures: z.array(z.string()),
    equipped: z.array(z.string().nullable()).length(TREASURE_SLOTS),
    potions,
  }),
  campaign: z.object({
    completedNodes: z.record(z.string(), z.object({ clears: z.number().int().min(1), firstClearedAt: z.string() })),
    /** Phần thưởng đã nhận (khoá "node:<id>" / "chapter:<id>") — nhận lại không bao giờ được thưởng lần hai */
    claimed: z.array(z.string()),
    currentChapterId: z.string(),
  }),
  achievements: z.record(z.string(), z.string()),
  learning: z.object({
    words: z.record(z.string(), wordEntry),
    unknown: z.array(z.string()),
    mastered: z.array(z.string()),
  }),
  settings: z.object({
    sound: z.boolean(),
    music: z.boolean(),
    volume: z.number().min(0).max(1),
    animation: z.enum(["full", "reduced"]),
    language: z.enum(["vi", "en"]),
  }),
  modes: z.object({
    arenaWins: z.number().int().min(0),
    bossRushBest: z.number().int().min(0),
    endlessBest: z.number().int().min(0),
    wordMasterBest: z.number().int().min(0),
    daily: z.object({ date: z.string(), score: z.number().int().min(0), completed: z.boolean() }),
  }),
  stats: z.object({
    battles: z.number().int().min(0),
    wins: z.number().int().min(0),
    losses: z.number().int().min(0),
    wordsPlayed: z.number().int().min(0),
    longestWord: z.string(),
    bestDamage: z.number().min(0),
    gemsUsed: z.number().int().min(0),
    enemiesDefeated: z.record(z.string(), z.number().int().min(0)),
  }),
});

export type SaveData = z.infer<typeof saveSchema>;

export function newSave(name = "Người viết sử"): SaveData {
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    player: { name, level: 1, exp: 0, gold: 0 },
    inventory: { treasures: [], equipped: Array(TREASURE_SLOTS).fill(null), potions: { ...STARTING_POTIONS } },
    campaign: { completedNodes: {}, claimed: [], currentChapterId: "ch-01" },
    achievements: {},
    learning: { words: {}, unknown: [], mastered: [] },
    settings: { sound: true, music: true, volume: 0.6, animation: "full", language: "vi" },
    modes: { arenaWins: 0, bossRushBest: 0, endlessBest: 0, wordMasterBest: 0, daily: { date: "", score: 0, completed: false } },
    stats: { battles: 0, wins: 0, losses: 0, wordsPlayed: 0, longestWord: "", bestDamage: 0, gemsUsed: 0, enemiesDefeated: {} },
  };
}

/** Mỗi migration nâng bản lưu từ phiên bản `from` lên `from + 1`. */
type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2: thêm modes; sổ từ vựng v1 là danh sách từ đã dùng ("learning.seen": string[]) → bản ghi theo từ.
  1: (data) => {
    const oldLearning = (data.learning ?? {}) as { seen?: string[]; unknown?: string[] };
    const now = typeof data.savedAt === "string" ? data.savedAt : new Date().toISOString();
    const words: Record<string, z.infer<typeof wordEntry>> = {};
    for (const w of oldLearning.seen ?? []) words[w] = { count: 1, first: now, last: now, best: 0 };
    return {
      ...data,
      version: 2,
      learning: { words, unknown: oldLearning.unknown ?? [], mastered: [] },
      modes: newSave().modes,
    };
  },
};

export type LoadResult = { ok: true; save: SaveData; migratedFrom: number | null } | { ok: false; error: string };

/** Kiểm tra + nâng cấp dữ liệu đọc được. Không bao giờ ném lỗi: dữ liệu hỏng trả về { ok: false }. */
export function parseSave(raw: unknown): LoadResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Bản lưu trống hoặc không phải object" };
  let data = raw as Record<string, unknown>;
  const original = typeof data.version === "number" ? data.version : NaN;
  if (!Number.isInteger(original) || original < 1) return { ok: false, error: "Bản lưu không có phiên bản hợp lệ" };
  if (original > SAVE_VERSION) return { ok: false, error: `Bản lưu từ phiên bản game mới hơn (v${original})` };
  try {
    for (let v = original; v < SAVE_VERSION; v++) data = MIGRATIONS[v](data);
  } catch (e) {
    return { ok: false, error: `Không nâng cấp được bản lưu: ${e instanceof Error ? e.message : String(e)}` };
  }
  const parsed = saveSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: `Bản lưu hỏng: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}` };
  return { ok: true, save: parsed.data, migratedFrom: original === SAVE_VERSION ? null : original };
}
