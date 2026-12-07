/**
 * Số liệu theo quy định, KIỂM TRA LẠI khi luật / giá thay đổi (cập nhật lần cuối 12/2026):
 * - Thuế TNCN tiền lương: Luật 109/2025/QH15, biểu 5 bậc từ kỳ tính thuế 2026.
 * - Giảm trừ gia cảnh: Nghị quyết 110/2025/UBTVQH15 (15,5 triệu; người phụ thuộc 6,2 triệu).
 * - Trần BHXH, BHYT: 20 × lương cơ sở 2.530.000 từ 01/7/2026. Trần BHTN: 20 × lương tối thiểu vùng 2026.
 * - Giá điện sinh hoạt: biểu 5 bậc từ 01/11/2026 (chưa VAT).
 */
export const RULES_UPDATED = "12/2026";

export const PERSONAL_DEDUCTION = 15_500_000;
export const DEPENDENT_DEDUCTION = 6_200_000;
const SOCIAL_CAP = 50_600_000;
export const REGION_MIN_WAGE = [5_310_000, 4_730_000, 4_140_000, 3_700_000] as const;
const TAX_BANDS = [
  [10_000_000, 0.05],
  [30_000_000, 0.1],
  [60_000_000, 0.2],
  [100_000_000, 0.3],
  [Infinity, 0.35],
] as const;

export function incomeTax(taxable: number): number {
  let tax = 0;
  let from = 0;
  for (const [to, rate] of TAX_BANDS) {
    if (taxable <= from) break;
    tax += (Math.min(taxable, to) - from) * rate;
    from = to;
  }
  return Math.round(tax);
}

export function grossToNet(gross: number, dependents = 0, region: 1 | 2 | 3 | 4 = 1, insuranceSalary = gross) {
  const social = Math.round(Math.min(insuranceSalary, SOCIAL_CAP) * 0.08);
  const health = Math.round(Math.min(insuranceSalary, SOCIAL_CAP) * 0.015);
  const unemployment = Math.round(Math.min(insuranceSalary, 20 * REGION_MIN_WAGE[region - 1]) * 0.01);
  const insurance = social + health + unemployment;
  const taxable = Math.max(0, gross - insurance - PERSONAL_DEDUCTION - dependents * DEPENDENT_DEDUCTION);
  const tax = incomeTax(taxable);
  return { social, health, unemployment, insurance, taxable, tax, net: gross - insurance - tax };
}

export const POWER_TIERS = [
  [100, 1901],
  [200, 2289],
  [400, 2894],
  [700, 3456],
  [Infinity, 3844],
] as const;

export function electricityBill(kwh: number, vat = 0.08) {
  const lines: { from: number; kwh: number; price: number; amount: number }[] = [];
  let from = 0;
  for (const [to, price] of POWER_TIERS) {
    if (kwh <= from) break;
    const used = Math.min(kwh, to) - from;
    lines.push({ from, kwh: used, price, amount: used * price });
    from = to;
  }
  const before = lines.reduce((s, l) => s + l.amount, 0);
  const tax = Math.round(before * vat);
  return { lines, before: Math.round(before), tax, total: Math.round(before) + tax };
}

/** `annuity`: trả đều hằng tháng. `declining`: gốc đều, lãi trên dư nợ giảm dần. */
export function loan(principal: number, yearlyRate: number, months: number, method: "annuity" | "declining") {
  const r = yearlyRate / 100 / 12;
  const rows: { month: number; principal: number; interest: number; payment: number; balance: number }[] = [];
  let balance = principal;
  const fixed = r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
  for (let month = 1; month <= months; month++) {
    const interest = balance * r;
    const part = method === "annuity" ? fixed - interest : principal / months;
    balance = Math.max(0, balance - part);
    rows.push({ month, principal: Math.round(part), interest: Math.round(interest), payment: Math.round(part + interest), balance: Math.round(balance) });
  }
  const interest = rows.reduce((s, x) => s + x.interest, 0);
  return { rows, interest, total: principal + interest };
}
