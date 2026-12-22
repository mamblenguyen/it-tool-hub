/** Đổi ngày dương ↔ âm và can chi của ngày. Thuần; ngày là Date UTC 0h. */
import { canChiYear, solarToLunar } from "../calendar/lunar";
import { marksFor } from "../calendar/holidays";
import { addDays, utcDate } from "./dates";

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

const lunarOf = (d: Date) => solarToLunar(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear());

/** Can chi của ngày, tính từ số ngày Julian. */
export function canChiDay(d: Date): string {
  const jd = Math.floor(d.getTime() / 86_400_000) + 2_440_588;
  const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
  const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
  return `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`;
}

export function describeDay(d: Date) {
  const lunar = lunarOf(d);
  return {
    lunar,
    year: canChiYear(lunar.year),
    day: canChiDay(d),
    marks: marksFor(d.getUTCMonth() + 1, d.getUTCDate(), lunar, lunarOf(addDays(d, 1))).map((m) => m.label),
  };
}

/** Ngày âm → ngày dương; null nếu ngày âm đó không tồn tại (tháng thiếu không có ngày 30, năm không nhuận tháng đó). */
export function lunarToSolar(day: number, month: number, year: number, leap = false): Date | null {
  if (![day, month, year].every(Number.isInteger) || day < 1 || day > 30 || month < 1 || month > 12 || year < MIN_YEAR || year > MAX_YEAR) return null;
  // năm âm lịch bắt đầu sớm nhất cuối tháng 1 và kết thúc muộn nhất giữa tháng 2 năm sau
  let d = utcDate(year, 1, 15);
  const end = utcDate(year + 1, 3, 1);
  for (; d < end; d = addDays(d, 1)) {
    const l = lunarOf(d);
    if (l.year === year && l.month === month && l.day === day && l.leap === leap) return d;
  }
  return null;
}
