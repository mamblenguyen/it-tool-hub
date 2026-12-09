/** Tuổi, khoảng cách giữa hai ngày, sinh nhật dương và âm. Chỉ làm việc với NGÀY (UTC 0h) nên không lệch múi giờ. */
import { canChiYear, solarToLunar } from "../calendar/lunar";
import { nextEvent } from "../reminders/schedule";

const DAY = 86_400_000;

export const utcDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

/** "2026-12-09" (ô nhập ngày của trình duyệt) → Date UTC; null nếu sai hoặc ngày không tồn tại. */
export function parseDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const date = utcDate(y, mo, d);
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? date : null;
}

export const toIso = (d: Date) => d.toISOString().slice(0, 10);

/** Hôm nay theo giờ Việt Nam, dạng ngày UTC. */
export function todayVN(now = new Date()): Date {
  const vn = new Date(now.getTime() + 7 * 3_600_000);
  return utcDate(vn.getUTCFullYear(), vn.getUTCMonth() + 1, vn.getUTCDate());
}

export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Cộng `n` tháng vào ngày `d`; nếu tháng đích không có ngày đó thì lấy ngày cuối tháng (31/1 + 1 tháng = 28 hoặc 29/2). */
export function addMonths(d: Date, n: number): Date {
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + n;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return utcDate(y, m, Math.min(d.getUTCDate(), daysInMonth(y, m)));
}

/** Số năm, tháng, ngày từ `from` đến `to` (from ≤ to), tính theo lịch như cách người ta tính tuổi. */
export function ymd(from: Date, to: Date) {
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (addMonths(from, months) > to) months -= 1;
  const days = daysBetween(addMonths(from, months), to);
  return { years: Math.floor(months / 12), months: months % 12, days };
}

/** Hai ngày bất kỳ (tự đổi chỗ nếu ngược): khoảng cách theo lịch, tổng ngày, tuần, ngày làm việc. */
export function difference(a: Date, b: Date) {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const total = daysBetween(from, to);
  let working = 0;
  for (let t = from.getTime(); t < to.getTime(); t += DAY) {
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) working++;
  }
  return { ...ymd(from, to), totalDays: total, weeks: Math.floor(total / 7), weekRemainder: total % 7, workingDays: working, reversed: a > b };
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

/** Ngày dương của sinh nhật tiếp theo (từ hôm nay trở đi). 29/2 được tính vào 28/2 ở năm thường. */
export function nextSolarBirthday(birth: Date, today: Date): Date {
  const m = birth.getUTCMonth() + 1;
  const d = birth.getUTCDate();
  for (let y = today.getUTCFullYear(); y <= today.getUTCFullYear() + 1; y++) {
    const c = utcDate(y, m, Math.min(d, daysInMonth(y, m)));
    if (c >= today) return c;
  }
  return today;
}

export type AgeInfo = {
  age: { years: number; months: number; days: number };
  totalDays: number;
  totalWeeks: number;
  totalMonths: number;
  weekday: number;
  next: { date: Date; inDays: number; turning: number };
  lunar: {
    birth: { day: number; month: number; year: number; leap: boolean; canChi: string };
    /** Tuổi mụ: tính cả năm đang mang thai, cộng 1 mỗi dịp Tết âm lịch */
    mu: number;
    nextBirthday: { date: Date; inDays: number } | null;
  };
};

/** Toàn bộ thông tin tuổi từ ngày sinh dương lịch. Null nếu ngày sinh ở tương lai. */
export function ageInfo(birth: Date, today: Date): AgeInfo | null {
  if (birth > today) return null;
  const age = ymd(birth, today);
  const totalDays = daysBetween(birth, today);
  const next = nextSolarBirthday(birth, today);
  const lb = solarToLunar(birth.getUTCDate(), birth.getUTCMonth() + 1, birth.getUTCFullYear());
  const lt = solarToLunar(today.getUTCDate(), today.getUTCMonth() + 1, today.getUTCFullYear());
  const nextLunar = nextEvent({ calendar: "LUNAR", repeat: "YEARLY", day: lb.day, month: lb.month, year: lb.year, daysBefore: 0, hour: 0 }, today);
  return {
    age,
    totalDays,
    totalWeeks: Math.floor(totalDays / 7),
    totalMonths: age.years * 12 + age.months,
    weekday: birth.getUTCDay(),
    next: { date: next, inDays: daysBetween(today, next), turning: next.getUTCFullYear() - birth.getUTCFullYear() },
    lunar: {
      birth: { day: lb.day, month: lb.month, year: lb.year, leap: lb.leap, canChi: canChiYear(lb.year) },
      mu: lt.year - lb.year + 1,
      nextBirthday: nextLunar ? { date: nextLunar, inDays: daysBetween(today, nextLunar) } : null,
    },
  };
}

export const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
