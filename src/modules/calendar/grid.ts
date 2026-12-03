export type Cell = { y: number; m: number; d: number; key: string; inMonth: boolean; dow: number };

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-03" — m là tháng 1–12 */
export const dateKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const keyOf = (date: Date) => dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());

/** Lưới 6 tuần × 7 ngày của một tháng, tuần bắt đầu từ thứ Hai. `month` là 1–12. dow: 0 = thứ Hai … 6 = Chủ nhật */
export function monthGrid(year: number, month: number): Cell[] {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(year, month - 1, 1 - offset + i);
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    return { y, m, d, key: dateKey(y, m, d), inMonth: m === month && y === year, dow: i % 7 };
  });
}

export const WEEKDAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"] as const;

/** Thứ trong tuần bằng tiếng Việt cho một ngày, vd. "Thứ Năm" */
export function weekdayName(y: number, m: number, d: number): string {
  const names = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  return names[new Date(y, m - 1, d).getDay()];
}
