/** Điểm trung bình học kỳ / tích lũy (GPA). Thuần.
 *  Thang quy đổi điểm hệ 10 → chữ → hệ 4 là thang phổ biến ở các trường đại học Việt Nam; mỗi trường có thể quy định khác,
 *  nên kết quả chỉ để tham khảo. */

export type Grade = { letter: string; point: number };

const SCALE: readonly { min: number; letter: string; point: number }[] = [
  { min: 8.5, letter: "A", point: 4 },
  { min: 8.0, letter: "B+", point: 3.5 },
  { min: 7.0, letter: "B", point: 3 },
  { min: 6.5, letter: "C+", point: 2.5 },
  { min: 5.5, letter: "C", point: 2 },
  { min: 5.0, letter: "D+", point: 1.5 },
  { min: 4.0, letter: "D", point: 1 },
  { min: 0, letter: "F", point: 0 },
];

/** Điểm hệ 10 (0–10) → chữ và điểm hệ 4. Null nếu ngoài khoảng. */
export function fromTen(score: number): Grade | null {
  if (!Number.isFinite(score) || score < 0 || score > 10) return null;
  const g = SCALE.find((s) => score >= s.min)!;
  return { letter: g.letter, point: g.point };
}

/** Điểm chữ → điểm hệ 4. Null nếu không nhận ra. */
export function fromLetter(letter: string): Grade | null {
  const g = SCALE.find((s) => s.letter === letter.trim().toUpperCase());
  return g ? { letter: g.letter, point: g.point } : null;
}

export const LETTERS = SCALE.map((s) => s.letter);

export type Course = { credits: number; /** điểm hệ 10 hoặc chữ, tùy chế độ */ score: string };

export type GpaResult = {
  gpa4: number;
  /** trung bình hệ 10 có trọng số (chỉ có khi nhập điểm hệ 10) */
  avg10: number | null;
  credits: number;
  counted: number;
  rank: string;
};

/** Xếp loại học lực theo điểm trung bình hệ 4. */
export function rank(gpa4: number): string {
  if (gpa4 >= 3.6) return "Xuất sắc";
  if (gpa4 >= 3.2) return "Giỏi";
  if (gpa4 >= 2.5) return "Khá";
  if (gpa4 >= 2.0) return "Trung bình";
  if (gpa4 >= 1.0) return "Yếu";
  return "Kém";
}

/**
 * Điểm trung bình có trọng số tín chỉ. Môn có tín chỉ ≤ 0 hoặc điểm trống/sai bị bỏ qua.
 * `mode` "ten": điểm hệ 10 · "letter": điểm chữ.
 */
export function gpa(courses: readonly Course[], mode: "ten" | "letter"): GpaResult | null {
  let credits = 0;
  let points = 0;
  let tenSum = 0;
  let counted = 0;
  for (const c of courses) {
    if (!(c.credits > 0)) continue;
    const text = c.score.trim().replace(",", ".");
    if (!text) continue;
    const grade = mode === "ten" ? fromTen(Number(text)) : fromLetter(text);
    if (!grade) continue;
    credits += c.credits;
    points += grade.point * c.credits;
    if (mode === "ten") tenSum += Number(text) * c.credits;
    counted++;
  }
  if (credits === 0) return null;
  const gpa4 = points / credits;
  return { gpa4, avg10: mode === "ten" ? tenSum / credits : null, credits, counted, rank: rank(gpa4) };
}

/** Cần đạt bao nhiêu điểm hệ 4 ở `nextCredits` tín chỉ tới để GPA tích lũy đạt `target`. Null nếu không thể (>4) hoặc dữ liệu sai. */
export function neededNext(currentGpa: number, currentCredits: number, nextCredits: number, target: number): number | null {
  if (!(nextCredits > 0) || !(currentCredits >= 0)) return null;
  const need = (target * (currentCredits + nextCredits) - currentGpa * currentCredits) / nextCredits;
  if (need > 4 + 1e-9) return null;
  return Math.max(0, need);
}
