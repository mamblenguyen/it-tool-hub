/**
 * Ngày lễ hưởng lương, đếm ngày công và ngày phép năm. Thuần; ngày là Date UTC 0h.
 * Số ngày lễ KIỂM TRA LẠI khi luật đổi (cập nhật lần cuối 12/2026): Bộ luật Lao động 2019 (11 ngày), thêm 24/11 từ 2026
 * và 27/7 từ 2027 theo luật sửa đổi Quốc hội thông qua ngày 21/11/2026.
 */
import { addDays, parseDate, toIso, utcDate } from "./dates";
import { lunarToSolar } from "./lunar-convert";

export type Holiday = { date: string; name: string };
export type WeekOff = "sat-sun" | "sat-half" | "sun";

/** Lịch đã công bố cho năm cụ thể (áp dụng cho công chức, viên chức; doanh nghiệp có thể chọn khác). */
const ANNOUNCED: Record<number, { tet?: string[]; national?: string[] }> = {
  2027: { tet: ["2027-02-04", "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10"], national: ["2027-09-02", "2027-09-03"] },
};

/** Ngày nghỉ lễ của một năm dương lịch, chưa tính nghỉ bù. Năm chưa công bố lịch thì Tết là ngày cuối năm âm và mùng 1–4. */
export function holidays(year: number): Holiday[] {
  const on = (m: number, d: number) => toIso(utcDate(year, m, d));
  const known = ANNOUNCED[year];
  const newYear = lunarToSolar(1, 1, year);
  const tet = known?.tet ?? (newYear ? [-1, 0, 1, 2, 3].map((n) => toIso(addDays(newYear, n))) : []);
  const hung = lunarToSolar(10, 3, year);
  const list: Holiday[] = [
    { date: on(1, 1), name: "Tết Dương lịch" },
    ...tet.map((date) => ({ date, name: "Tết Nguyên đán" })),
    ...(hung ? [{ date: toIso(hung), name: "Giỗ Tổ Hùng Vương" }] : []),
    { date: on(4, 30), name: "Ngày Giải phóng miền Nam" },
    { date: on(5, 1), name: "Quốc tế Lao động" },
    ...(year >= 2027 ? [{ date: on(7, 27), name: "Ngày Thương binh, liệt sĩ" }] : []),
    ...(known?.national ?? [on(9, 2), on(9, 3)]).map((date) => ({ date, name: "Quốc khánh" })),
    ...(year >= 2026 ? [{ date: on(11, 24), name: "Ngày Văn hóa Việt Nam" }] : []),
  ];
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

const restValue = (d: Date, off: WeekOff) => {
  const wd = d.getUTCDay();
  if (wd === 0) return 1;
  if (wd === 6) return off === "sat-sun" ? 1 : off === "sat-half" ? 0.5 : 0;
  return 0;
};

/** Thêm ngày nghỉ bù: ngày lễ trùng ngày nghỉ hằng tuần được nghỉ vào ngày làm việc kế tiếp. */
export function withCompensation(list: Holiday[], off: WeekOff): Holiday[] {
  const taken = new Set(list.map((h) => h.date));
  const out = [...list];
  for (const h of list) {
    let d = parseDate(h.date)!;
    if (restValue(d, off) < 1) continue;
    do d = addDays(d, 1);
    while (restValue(d, off) === 1 || taken.has(toIso(d)));
    taken.add(toIso(d));
    out.push({ date: toIso(d), name: `Nghỉ bù ${h.name}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Đếm từ `from` đến `to`, tính cả hai đầu. `extra` là ngày nghỉ riêng của công ty. Null nếu khoảng quá dài hoặc ngược. */
export function countWorkdays(from: Date, to: Date, off: WeekOff, extra: string[] = []) {
  const total = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (total < 1 || total > 1100) return null;
  const all: Holiday[] = [];
  // lấy cả năm trước để không sót ngày nghỉ bù chuyển sang đầu năm
  for (let y = from.getUTCFullYear() - 1; y <= to.getUTCFullYear(); y++) all.push(...holidays(y));
  for (const date of extra) if (parseDate(date) && !all.some((h) => h.date === date)) all.push({ date, name: "Nghỉ riêng" });
  const off_ = new Map(withCompensation(all, off).map((h) => [h.date, h.name]));
  let workdays = 0;
  let weekend = 0;
  const inRange: Holiday[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rest = restValue(d, off);
    const name = off_.get(toIso(d));
    if (name) {
      inRange.push({ date: toIso(d), name });
      weekend += rest;
    } else {
      workdays += 1 - rest;
      weekend += rest;
    }
  }
  return { total, workdays, weekend, holidays: inRange };
}

/**
 * Ngày phép năm (Điều 113, 114 Bộ luật Lao động): 12, 14 hoặc 16 ngày theo điều kiện làm việc, cứ đủ 5 năm thêm 1 ngày;
 * làm chưa đủ 12 tháng thì tính theo tỷ lệ số tháng.
 */
export function annualLeave(base: 12 | 14 | 16, years: number, months: number) {
  if (!Number.isInteger(years) || !Number.isInteger(months) || years < 0 || years > 50 || months < 0 || months > 11) return null;
  const worked = years * 12 + months;
  if (worked === 0) return null;
  const bonus = Math.floor(years / 5);
  return { bonus, days: worked < 12 ? Math.round(((base * worked) / 12) * 10) / 10 : base + bonus };
}
