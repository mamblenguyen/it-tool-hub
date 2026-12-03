import type { LunarDate } from "./lunar";

/** holiday: ngày nghỉ lễ (tô đỏ) · lunar: ngày lễ âm lịch (tô xanh) · memo: ngày kỷ niệm (tô vàng) */
export type Mark = { label: string; kind: "holiday" | "lunar" | "memo" };

const SOLAR: Record<string, Mark> = {
  "1/1": { label: "Tết Dương lịch", kind: "holiday" },
  "14/2": { label: "Valentine", kind: "memo" },
  "8/3": { label: "Quốc tế Phụ nữ", kind: "memo" },
  "30/4": { label: "Giải phóng miền Nam", kind: "holiday" },
  "1/5": { label: "Quốc tế Lao động", kind: "holiday" },
  "1/6": { label: "Quốc tế Thiếu nhi", kind: "memo" },
  "2/9": { label: "Quốc khánh", kind: "holiday" },
  "20/10": { label: "Phụ nữ Việt Nam", kind: "memo" },
  "20/11": { label: "Nhà giáo Việt Nam", kind: "memo" },
  "25/12": { label: "Giáng sinh", kind: "memo" },
};

const LUNAR: Record<string, Mark> = {
  "1/1": { label: "Mùng 1 Tết", kind: "holiday" },
  "2/1": { label: "Mùng 2 Tết", kind: "holiday" },
  "3/1": { label: "Mùng 3 Tết", kind: "holiday" },
  "15/1": { label: "Rằm tháng Giêng", kind: "lunar" },
  "3/3": { label: "Tết Hàn thực", kind: "lunar" },
  "10/3": { label: "Giỗ Tổ Hùng Vương", kind: "holiday" },
  "15/4": { label: "Lễ Phật Đản", kind: "lunar" },
  "5/5": { label: "Tết Đoan Ngọ", kind: "lunar" },
  "15/7": { label: "Lễ Vu Lan", kind: "lunar" },
  "15/8": { label: "Tết Trung thu", kind: "lunar" },
  "23/12": { label: "Ông Táo chầu trời", kind: "lunar" },
};

/**
 * Các ngày lễ / kỷ niệm rơi vào một ngày. `nextLunar` là âm lịch của ngày hôm sau, để nhận ra Giao thừa
 * (ngày cuối tháng Chạp, tháng Chạp có thể 29 hoặc 30 ngày).
 */
export function marksFor(month: number, day: number, lunar: LunarDate, nextLunar: LunarDate): Mark[] {
  const marks: Mark[] = [];
  const solar = SOLAR[`${day}/${month}`];
  if (solar) marks.push(solar);
  if (!lunar.leap) {
    const l = LUNAR[`${lunar.day}/${lunar.month}`];
    if (l) marks.push(l);
    if (lunar.month === 12 && nextLunar.month === 1) marks.push({ label: "Giao thừa", kind: "holiday" });
  }
  return marks;
}
