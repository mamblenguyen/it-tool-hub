/** Lãi kép / tiết kiệm và các phép tính phần trăm. Thuần, không đụng giao diện. */

export type CompoundInput = {
  /** Số tiền gửi ban đầu */
  principal: number;
  /** Số tiền góp thêm mỗi tháng */
  monthly: number;
  /** Lãi suất năm, tính theo % (vd 6 = 6%/năm) */
  ratePct: number;
  years: number;
  /** Số lần nhập lãi vào gốc mỗi năm: 1 (năm), 4 (quý), 12 (tháng), 365 (ngày) */
  perYear: 1 | 4 | 12 | 365;
};

export type YearRow = { year: number; contributed: number; interest: number; balance: number };

/**
 * Mô phỏng từng tháng: tiền góp thêm vào cuối mỗi tháng, lãi được nhập gốc theo `perYear`.
 * Dùng lãi suất tương đương theo tháng để mọi kỳ nhập lãi cho kết quả nhất quán.
 */
export function compound({ principal, monthly, ratePct, years, perYear }: CompoundInput) {
  const months = Math.max(0, Math.round(years * 12));
  const effectiveYear = (1 + ratePct / 100 / perYear) ** perYear - 1;
  const monthRate = (1 + effectiveYear) ** (1 / 12) - 1;
  let balance = principal;
  let contributed = principal;
  const rows: YearRow[] = [];
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + monthRate) + monthly;
    contributed += monthly;
    if (m % 12 === 0 || m === months) rows.push({ year: Math.ceil(m / 12), contributed, interest: balance - contributed, balance });
  }
  return { balance, contributed, interest: balance - contributed, rows, months };
}

/**
 * Mỗi tháng cần góp bao nhiêu để đạt mục tiêu sau `years` năm (đã có sẵn `principal`).
 * Trả về 0 nếu số tiền ban đầu đã đủ.
 */
export function monthlyForGoal(goal: number, principal: number, ratePct: number, years: number, perYear: CompoundInput["perYear"] = 12): number {
  const months = Math.round(years * 12);
  if (months <= 0) return Math.max(0, goal - principal);
  const base = compound({ principal, monthly: 0, ratePct, years, perYear }).balance;
  if (base >= goal) return 0;
  // balance tuyến tính theo mức góp hằng tháng → giải trực tiếp bằng hai điểm
  const one = compound({ principal: 0, monthly: 1, ratePct, years, perYear }).balance;
  return (goal - base) / one;
}

/** Bao nhiêu năm để tiền nhân đôi (quy tắc 72 và tính chính xác). */
export function doublingYears(ratePct: number, perYear: CompoundInput["perYear"] = 12): { rule72: number; exact: number } | null {
  if (ratePct <= 0) return null;
  const effective = (1 + ratePct / 100 / perYear) ** perYear;
  return { rule72: 72 / ratePct, exact: Math.log(2) / Math.log(effective) };
}

// ---------- phần trăm ----------

export const percentOf = (pct: number, value: number) => (value * pct) / 100;

/** `part` là bao nhiêu % của `whole` (null nếu whole = 0). */
export const whatPercent = (part: number, whole: number) => (whole === 0 ? null : (part / whole) * 100);

/** Thay đổi từ `from` sang `to`, theo % (null nếu from = 0). */
export const percentChange = (from: number, to: number) => (from === 0 ? null : ((to - from) / Math.abs(from)) * 100);

/** Giá sau khi giảm `pct`%, có thể giảm thêm `extraPct`% (giảm nối tiếp, không cộng dồn). */
export function discounted(price: number, pct: number, extraPct = 0) {
  const afterFirst = price * (1 - pct / 100);
  const final = afterFirst * (1 - extraPct / 100);
  return { final, saved: price - final, effectivePct: price === 0 ? 0 : ((price - final) / price) * 100 };
}

/** VAT: từ giá chưa thuế sang giá có thuế, hoặc ngược lại. */
export function vat(amount: number, ratePct: number, mode: "add" | "remove") {
  if (mode === "add") {
    const tax = (amount * ratePct) / 100;
    return { net: amount, tax, gross: amount + tax };
  }
  const net = amount / (1 + ratePct / 100);
  return { net, tax: amount - net, gross: amount };
}
