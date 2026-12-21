import "server-only";
import { db } from "@/core/db";
import { todayVN } from "@/modules/calculators/dates";
import { LEGACY_SAMPLES } from "./legacy-samples";
import { LETTER_LIBRARY } from "./library";
import { letterIndexFor } from "./model";

const SEED_FLAG = { tool: "letters", key: "SEEDED" } as const;

const libraryRows = () => LETTER_LIBRARY.map((l, i) => ({ number: i + 1, title: l.title, body: l.body }));

/** Các thư đang có toàn là thư mẫu cũ còn nguyên bản (đúng từng chữ)? Có sửa, thêm hay xóa dù một thư thì là không. */
async function onlyPristineLegacy(): Promise<boolean> {
  const rows = await db.letter.findMany({ select: { title: true, body: true } });
  if (rows.length === 0 || rows.length > LEGACY_SAMPLES.length) return false;
  const known = new Set(LEGACY_SAMPLES.map((l) => `${l.title}\u0000${l.body}`));
  return rows.every((r) => known.has(`${r.title}\u0000${r.body}`));
}

/**
 * Lần đầu (chưa có thư nào và chưa từng nạp): nạp bộ thư của Hub. Có cờ "đã nạp" nên khi quản trị viên xóa hết thư,
 * bộ thư không tự quay lại; muốn nạp lại thì bấm nút ở /admin/letters. Hai yêu cầu cùng lúc không gây lỗi vì số thứ tự là duy nhất.
 *
 * Nâng cấp từ bản cũ: nếu chỉ có đúng các thư mẫu cũ còn nguyên bản thì thay bằng bộ đầy đủ. Mọi trường hợp khác (đã sửa,
 * đã thêm thư riêng) thì để nguyên, quản trị viên tự thêm phần còn thiếu ở /admin/letters.
 */
export async function ensureDefaultLetters() {
  const seeded = await db.toolSetting.findUnique({ where: { tool_key: SEED_FLAG }, select: { key: true } });
  if (seeded) return;
  const count = await db.letter.count();
  if (count > 0 && !(await onlyPristineLegacy())) return;
  try {
    // đổi trong một giao dịch: không có lúc nào trang thấy bảng thư trống
    await db.$transaction(async (tx) => {
      if (count > 0) await tx.letter.deleteMany();
      await tx.letter.createMany({ data: libraryRows(), skipDuplicates: true });
    });
  } finally {
    await db.toolSetting.upsert({ where: { tool_key: SEED_FLAG }, create: { ...SEED_FLAG, value: "1" }, update: {} });
  }
}

/** Thêm các thư của Hub mà danh sách chưa có (so theo tiêu đề), nối tiếp số thứ tự. Trả số thư đã thêm. */
export async function addMissingLibraryLetters(): Promise<number> {
  const have = new Set((await db.letter.findMany({ select: { title: true } })).map((l) => l.title));
  const missing = LETTER_LIBRARY.filter((l) => !have.has(l.title));
  if (!missing.length) return 0;
  const start = ((await db.letter.aggregate({ _max: { number: true } }))._max.number ?? 0) + 1;
  const r = await db.letter.createMany({ data: missing.map((l, i) => ({ number: start + i, title: l.title, body: l.body })), skipDuplicates: true });
  return r.count;
}

/** Nạp lại bộ thư của Hub theo yêu cầu của quản trị viên, chỉ khi danh sách đang trống. Trả số thư đã nạp. */
export async function loadLibraryLetters(): Promise<number> {
  if ((await db.letter.count()) > 0) return 0;
  const r = await db.letter.createMany({ data: libraryRows(), skipDuplicates: true });
  return r.count;
}

export type PublicLetter = { number: number; title: string; body: string; author: string };
const pick = { number: true, title: true, body: true, author: true } as const;

/** Thư của một ngày (mặc định hôm nay theo giờ Việt Nam). Null khi chưa có thư nào đang bật. */
export async function letterOfDay(day: Date = todayVN()): Promise<PublicLetter | null> {
  await ensureDefaultLetters();
  const count = await db.letter.count({ where: { active: true } });
  const index = letterIndexFor(day, count);
  if (index < 0) return null;
  return db.letter.findFirst({ where: { active: true }, orderBy: { number: "asc" }, skip: index, select: pick });
}

/** Thư các ngày gần đây (không kể hôm nay), mới nhất trước. Mỗi ngày một thư, bỏ qua ngày trùng thư. */
export async function recentLetters(days = 6, today: Date = todayVN()): Promise<{ day: Date; letter: PublicLetter }[]> {
  await ensureDefaultLetters();
  const all = await db.letter.findMany({ where: { active: true }, orderBy: { number: "asc" }, select: pick });
  const out: { day: Date; letter: PublicLetter }[] = [];
  const seen = new Set<number>();
  for (let i = 1; i <= days; i++) {
    const day = new Date(today.getTime() - i * 86_400_000);
    const letter = all[letterIndexFor(day, all.length)];
    if (letter && !seen.has(letter.number)) {
      seen.add(letter.number);
      out.push({ day, letter });
    }
  }
  return out;
}

/** Một thư theo số thứ tự cho trang công khai; thư đã ẩn thì không thấy. */
export const letterByNumber = (number: number) => db.letter.findFirst({ where: { number, active: true }, select: pick });
