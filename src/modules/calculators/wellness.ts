/** Calo, thai kỳ, chu kỳ kinh nguyệt, giấc ngủ. Chỉ để tham khảo, không thay bác sĩ. Thuần; ngày là Date UTC 0h. */
import { addDays, daysBetween } from "./dates";

export const ACTIVITY = [
  { factor: 1.2, label: "Ít vận động (ngồi làm việc, hầu như không tập)" },
  { factor: 1.375, label: "Nhẹ (tập 1–3 buổi mỗi tuần)" },
  { factor: 1.55, label: "Vừa (tập 3–5 buổi mỗi tuần)" },
  { factor: 1.725, label: "Nhiều (tập 6–7 buổi mỗi tuần)" },
  { factor: 1.9, label: "Rất nhiều (lao động nặng hoặc tập ngày 2 lần)" },
] as const;

/** Công thức Mifflin-St Jeor, dành cho người lớn (15–80 tuổi). */
export function energy(sex: "male" | "female", age: number, kg: number, cm: number, factor: number) {
  if (!(age >= 15 && age <= 80 && kg >= 30 && kg <= 300 && cm >= 120 && cm <= 230)) return null;
  const bmr = 10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161);
  const tdee = bmr * factor;
  // không gợi ý ăn dưới mức tối thiểu khi giảm cân
  const floor = sex === "male" ? 1500 : 1200;
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    lose: Math.round(Math.max(floor, tdee - 500)),
    gain: Math.round(tdee + 300),
    waterMin: Math.round((kg * 30) / 100) / 10,
    waterMax: Math.round((kg * 35) / 100) / 10,
  };
}

/** Thai kỳ tính từ ngày đầu kỳ kinh cuối (quy tắc Naegele, chỉnh theo độ dài chu kỳ). */
export function pregnancy(lastPeriod: Date, today: Date, cycle = 28) {
  if (!(cycle >= 20 && cycle <= 45)) return null;
  const start = addDays(lastPeriod, cycle - 28);
  const days = daysBetween(start, today);
  const passed = daysBetween(lastPeriod, today);
  if (passed < 0 || days > 44 * 7) return null;
  const age = Math.max(0, days);
  const due = addDays(start, 280);
  return {
    due,
    weeks: Math.floor(age / 7),
    days: age % 7,
    daysLeft: daysBetween(today, due),
    trimester: age < 14 * 7 ? 1 : age < 28 * 7 ? 2 : 3,
    milestones: [
      { label: "Siêu âm đo độ mờ da gáy (tuần 11–13)", from: addDays(start, 11 * 7), to: addDays(start, 13 * 7 + 6) },
      { label: "Siêu âm hình thái (tuần 20–24)", from: addDays(start, 20 * 7), to: addDays(start, 24 * 7 + 6) },
      { label: "Xét nghiệm đường huyết thai kỳ (tuần 24–28)", from: addDays(start, 24 * 7), to: addDays(start, 28 * 7) },
      { label: "Thai đủ tháng (tuần 39–40)", from: addDays(start, 39 * 7), to: addDays(start, 40 * 7 + 6) },
    ],
  };
}

export type CycleRow = { period: Date; periodEnd: Date; ovulation: Date; fertileFrom: Date; fertileTo: Date };

/** Dự đoán các kỳ tới: rụng trứng khoảng 14 ngày trước kỳ kế tiếp, dễ thụ thai từ 5 ngày trước đến 1 ngày sau đó. */
export function cycles(lastPeriod: Date, today: Date, cycle: number, length: number, count = 6): CycleRow[] | null {
  if (!Number.isInteger(cycle) || !Number.isInteger(length) || cycle < 20 || cycle > 45 || length < 1 || length > 10) return null;
  if (lastPeriod > today) return null;
  // bắt đầu từ chu kỳ đang diễn ra
  const skip = Math.floor(daysBetween(lastPeriod, today) / cycle);
  return Array.from({ length: count }, (_, i) => {
    const period = addDays(lastPeriod, (skip + i) * cycle);
    const ovulation = addDays(period, cycle - 14);
    return { period, periodEnd: addDays(period, length - 1), ovulation, fertileFrom: addDays(ovulation, -5), fertileTo: addDays(ovulation, 1) };
  });
}

const DAY_MIN = 1440;
export const SLEEP_CYCLE = 90;
export const FALL_ASLEEP = 15;

export const formatClock = (minutes: number) => {
  const m = ((minutes % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** "06:30" → số phút trong ngày; null nếu sai. */
export function parseClock(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

/** `wake`: biết giờ cần dậy, tìm giờ lên giường. `sleep`: biết giờ lên giường, tìm giờ nên dậy. */
export function sleepTimes(mode: "wake" | "sleep", at: number) {
  return [6, 5, 4, 3].map((n) => {
    const asleep = n * SLEEP_CYCLE;
    return { cycles: n, hours: asleep / 60, time: formatClock(mode === "wake" ? at - asleep - FALL_ASLEEP : at + asleep + FALL_ASLEEP) };
  });
}
