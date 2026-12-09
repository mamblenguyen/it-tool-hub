/** Chỉ số khối cơ thể (BMI). Thuần, không đụng giao diện. */

export type BmiClass = { id: "thin" | "normal" | "over" | "obese1" | "obese2"; label: string; tone: "amber" | "green" | "red" };

/**
 * Phân loại theo ngưỡng WHO khu vực châu Á - Thái Bình Dương (dùng cho người Việt):
 * dưới 18,5 gầy · 18,5–22,9 bình thường · 23–24,9 thừa cân · 25–29,9 béo phì độ I · từ 30 béo phì độ II.
 */
export function classify(bmi: number): BmiClass {
  if (bmi < 18.5) return { id: "thin", label: "Thiếu cân", tone: "amber" };
  if (bmi < 23) return { id: "normal", label: "Bình thường", tone: "green" };
  if (bmi < 25) return { id: "over", label: "Thừa cân", tone: "amber" };
  if (bmi < 30) return { id: "obese1", label: "Béo phì độ I", tone: "red" };
  return { id: "obese2", label: "Béo phì độ II", tone: "red" };
}

export type BmiResult = { bmi: number; cls: BmiClass; healthyMin: number; healthyMax: number; toLose: number; toGain: number };

/** Null khi chiều cao hoặc cân nặng không hợp lý. */
export function bmi(weightKg: number, heightCm: number): BmiResult | null {
  if (!(weightKg >= 10 && weightKg <= 400) || !(heightCm >= 80 && heightCm <= 250)) return null;
  const m = heightCm / 100;
  const value = weightKg / (m * m);
  const healthyMin = 18.5 * m * m;
  const healthyMax = 22.9 * m * m;
  return {
    bmi: Math.round(value * 10) / 10,
    cls: classify(value),
    healthyMin: Math.round(healthyMin * 10) / 10,
    healthyMax: Math.round(healthyMax * 10) / 10,
    toLose: Math.max(0, Math.round((weightKg - healthyMax) * 10) / 10),
    toGain: Math.max(0, Math.round((healthyMin - weightKg) * 10) / 10),
  };
}

/** Đổi số đo Anh sang hệ mét để người dùng nhập feet/pound. */
export const lbToKg = (lb: number) => lb * 0.45359237;
export const ftInToCm = (ft: number, inch: number) => (ft * 12 + inch) * 2.54;
