/** Tính ngày diễn ra và giờ gửi của một lời nhắc (giờ Việt Nam, UTC+7). Thuần, dùng được ở client lẫn server. */
import { solarToLunar } from "../calendar/lunar";

export type Rule = {
  calendar: "SOLAR" | "LUNAR";
  repeat: "NONE" | "MONTHLY" | "YEARLY";
  day: number;
  month: number;
  year: number;
  daysBefore: number;
  hour: number;
};

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const lunarOf = (date: Date) => solarToLunar(date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear());
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Ngày hôm nay theo giờ Việt Nam, dạng 00:00 UTC. */
export function vnToday(now = new Date()): Date {
  const vn = new Date(now.getTime() + 7 * 3_600_000);
  return utc(vn.getUTCFullYear(), vn.getUTCMonth() + 1, vn.getUTCDate());
}

/** Thời điểm cuối cùng của ngày hôm nay theo giờ Việt Nam. */
export const endOfVNDay = (now = new Date()) => new Date(vnToday(now).getTime() + DAY - 7 * 3_600_000 - 1);

/** Ngày âm `day` khớp với `date`; tháng thiếu thì ngày 30 rơi vào ngày 29 (ngày cuối tháng). */
function matchesLunarDay(date: Date, day: number): boolean {
  const l = lunarOf(date);
  if (l.day === day) return true;
  return day === 30 && l.day === 29 && lunarOf(new Date(date.getTime() + DAY)).day === 1;
}

/** Ngày dương của ngày/tháng âm trong năm âm `year` (bỏ qua tháng nhuận); null nếu không có. */
export function lunarToSolar(day: number, month: number, year: number): Date | null {
  // tháng 1 âm bắt đầu sớm nhất cuối tháng 1 dương; tháng 12 âm kết thúc muộn nhất giữa tháng 2 năm sau
  for (let t = utc(year, 1, 1).getTime(), end = utc(year + 1, 3, 1).getTime(); t < end; t += DAY) {
    const date = new Date(t);
    const l = lunarOf(date);
    if (l.year === year && l.month === month && !l.leap && matchesLunarDay(date, day)) return date;
  }
  return null;
}

/** Lần diễn ra đầu tiên từ ngày `from` trở đi; null nếu không còn (lời nhắc một lần đã qua). */
export function nextEvent(rule: Rule, from: Date): Date | null {
  const { calendar, repeat, day, month, year } = rule;
  if (repeat === "NONE") {
    const date = calendar === "LUNAR" ? lunarToSolar(day, month, year) : utc(year, month, Math.min(day, lastDayOfMonth(year, month)));
    return date && date >= from ? date : null;
  }
  if (repeat === "YEARLY") {
    const y = from.getUTCFullYear();
    for (let candidate = y - 1; candidate <= y + 2; candidate++) {
      const date = calendar === "LUNAR" ? lunarToSolar(day, month, candidate) : utc(candidate, month, Math.min(day, lastDayOfMonth(candidate, month)));
      if (date && date >= from) return date;
    }
    return null;
  }
  // hằng tháng
  if (calendar === "LUNAR") {
    for (let i = 0; i < 65; i++) {
      const date = new Date(from.getTime() + i * DAY);
      if (matchesLunarDay(date, day)) return date;
    }
    return null;
  }
  for (let i = 0; i < 3; i++) {
    const first = utc(from.getUTCFullYear(), from.getUTCMonth() + 1 + i, 1);
    const y = first.getUTCFullYear();
    const m = first.getUTCMonth() + 1;
    const date = utc(y, m, Math.min(day, lastDayOfMonth(y, m)));
    if (date >= from) return date;
  }
  return null;
}

/** Thời điểm gửi: `daysBefore` ngày trước sự kiện, lúc `hour` giờ Việt Nam. */
export const notifyTime = (rule: Pick<Rule, "daysBefore" | "hour">, event: Date) => new Date(event.getTime() - rule.daysBefore * DAY + (rule.hour - 7) * 3_600_000);

/**
 * Lịch cho lời nhắc vừa tạo / sửa (`from` = hôm nay) hoặc vừa gửi xong (`from` = ngày sau sự kiện).
 * Giờ gửi đã qua mà sự kiện chưa tới thì gửi ngay; sự kiện hôm nay đã quá giờ thì chuyển sang lần sau (nếu có lặp).
 */
export function plan(rule: Rule, now = new Date(), from = vnToday(now)): { eventDate: Date | null; notifyAt: Date | null } {
  let event = nextEvent(rule, from);
  if (event && rule.repeat !== "NONE" && notifyTime(rule, event) <= now && event.getTime() === vnToday(now).getTime()) {
    event = nextEvent(rule, new Date(event.getTime() + DAY));
  }
  if (!event) return { eventDate: null, notifyAt: null };
  const at = notifyTime(rule, event);
  return { eventDate: event, notifyAt: at > now ? at : now };
}
