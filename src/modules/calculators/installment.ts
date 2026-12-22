/** Lãi suất thật của mua trả góp. Thuần. */

/** Giá trị hiện tại của `months` kỳ trả `payment` với lãi tháng `r`. */
const presentValue = (payment: number, r: number, months: number) => (r === 0 ? payment * months : (payment * (1 - Math.pow(1 + r, -months))) / r);

export type InstallmentResult = {
  /** Số tiền thực sự được "vay": giá trừ trả trước trừ phí thu ngay */
  received: number;
  totalPaid: number;
  /** Số tiền trả nhiều hơn so với mua đứt */
  extra: number;
  monthlyRate: number;
  /** % mỗi năm = lãi tháng × 12 */
  yearlyNominal: number;
  /** % mỗi năm có tính lãi nhập gốc */
  yearlyEffective: number;
};

/** Null khi số liệu vô lý (trả trước và phí lớn hơn giá hàng, kỳ hạn sai…). */
export function installment(price: number, down: number, fee: number, monthly: number, months: number): InstallmentResult | null {
  const received = price - down - fee;
  if (!(price > 0 && down >= 0 && fee >= 0 && monthly > 0 && received > 0) || !Number.isInteger(months) || months < 1 || months > 600) return null;
  const paid = monthly * months;
  let r = 0;
  if (paid > received + 0.5) {
    // tìm r sao cho giá trị hiện tại các kỳ trả đúng bằng số tiền nhận (chia đôi, PV giảm dần theo r)
    let lo = 0;
    let hi = 1;
    while (presentValue(monthly, hi, months) > received && hi < 1e6) hi *= 2;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      if (presentValue(monthly, mid, months) > received) lo = mid;
      else hi = mid;
    }
    r = (lo + hi) / 2;
  }
  const totalPaid = down + fee + paid;
  return { received, totalPaid, extra: totalPaid - price, monthlyRate: r * 100, yearlyNominal: r * 1200, yearlyEffective: (Math.pow(1 + r, 12) - 1) * 100 };
}

/** Kỳ trả hằng tháng khi bên bán báo "lãi phẳng": lãi luôn tính trên toàn bộ số vay ban đầu. */
export const flatPayment = (principal: number, flatMonthlyPct: number, months: number) => principal / months + (principal * flatMonthlyPct) / 100;
