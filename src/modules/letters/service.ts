import "server-only";
import { db } from "@/core/db";
import { todayVN } from "@/modules/calculators/dates";
import { DEFAULT_LETTERS } from "./defaults";
import { letterIndexFor } from "./model";

/**
 * Nạp 30 thư mẫu do IT Tool Hub tự viết, CHỈ khi quản trị viên bấm nút và chưa có thư nào.
 * Hub không tự nạp thư và không chứa nội dung của sách nào.
 */
export async function loadSampleLetters(): Promise<number> {
  if ((await db.letter.count()) > 0) return 0;
  const r = await db.letter.createMany({ data: DEFAULT_LETTERS.map((l, i) => ({ number: i + 1, title: l.title, body: l.body })), skipDuplicates: true });
  return r.count;
}

export type PublicLetter = { number: number; title: string; body: string; author: string };
const pick = { number: true, title: true, body: true, author: true } as const;

/** Thư của một ngày (mặc định hôm nay theo giờ Việt Nam). Null khi chưa có thư nào đang bật. */
export async function letterOfDay(day: Date = todayVN()): Promise<PublicLetter | null> {
  const count = await db.letter.count({ where: { active: true } });
  const index = letterIndexFor(day, count);
  if (index < 0) return null;
  return db.letter.findFirst({ where: { active: true }, orderBy: { number: "asc" }, skip: index, select: pick });
}

/** Thư các ngày gần đây (không kể hôm nay), mới nhất trước. Mỗi ngày một thư, bỏ qua ngày trùng thư. */
export async function recentLetters(days = 6, today: Date = todayVN()): Promise<{ day: Date; letter: PublicLetter }[]> {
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
