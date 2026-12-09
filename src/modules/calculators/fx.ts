/** Quy đổi tiền tệ từ bảng tỷ giá theo USD. Thuần: nguồn tỷ giá được lấy ở server (src/app/api/fx). */

export type Rates = Record<string, number>;

/** Các đồng tiền hay dùng, xếp trước; mã khác trong bảng tỷ giá xếp sau theo thứ tự chữ cái. */
export const POPULAR: readonly { code: string; name: string }[] = [
  { code: "VND", name: "Đồng Việt Nam" },
  { code: "USD", name: "Đô la Mỹ" },
  { code: "EUR", name: "Euro" },
  { code: "JPY", name: "Yên Nhật" },
  { code: "KRW", name: "Won Hàn Quốc" },
  { code: "CNY", name: "Nhân dân tệ" },
  { code: "GBP", name: "Bảng Anh" },
  { code: "AUD", name: "Đô la Úc" },
  { code: "CAD", name: "Đô la Canada" },
  { code: "SGD", name: "Đô la Singapore" },
  { code: "THB", name: "Baht Thái" },
  { code: "HKD", name: "Đô la Hồng Kông" },
  { code: "TWD", name: "Đô la Đài Loan" },
  { code: "MYR", name: "Ringgit Malaysia" },
  { code: "IDR", name: "Rupiah Indonesia" },
  { code: "PHP", name: "Peso Philippines" },
  { code: "LAK", name: "Kíp Lào" },
  { code: "KHR", name: "Riel Campuchia" },
  { code: "CHF", name: "Franc Thụy Sĩ" },
  { code: "NZD", name: "Đô la New Zealand" },
  { code: "RUB", name: "Rúp Nga" },
  { code: "INR", name: "Rupee Ấn Độ" },
  { code: "AED", name: "Dirham UAE" },
  { code: "SAR", name: "Riyal Ả Rập Xê Út" },
];

const NAME = new Map(POPULAR.map((p) => [p.code, p.name]));
export const currencyName = (code: string) => NAME.get(code) ?? code;

/** Danh sách mã có trong bảng tỷ giá, đồng tiền phổ biến lên trước. */
export function currencyList(rates: Rates): { code: string; name: string }[] {
  const popular = POPULAR.filter((p) => p.code in rates);
  const rest = Object.keys(rates)
    .filter((c) => !NAME.has(c))
    .sort()
    .map((code) => ({ code, name: code }));
  return [...popular, ...rest];
}

/** Đổi `amount` từ `from` sang `to`. Null nếu thiếu tỷ giá. */
export function convertCurrency(amount: number, from: string, to: string, rates: Rates): number | null {
  const a = rates[from];
  const b = rates[to];
  if (!(a > 0) || !(b > 0) || !Number.isFinite(amount)) return null;
  return (amount / a) * b;
}

/** Số tiền hiển thị: VND, JPY, KRW... không có phần lẻ; còn lại 2 chữ số, hoặc nhiều hơn khi số rất nhỏ. */
export function formatMoney(n: number, code: string): string {
  const whole = ["VND", "JPY", "KRW", "IDR", "LAK", "KHR"].includes(code);
  const digits = whole ? 0 : Math.abs(n) < 1 && n !== 0 ? 4 : 2;
  return n.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

/** Kiểm tra và làm sạch dữ liệu tỷ giá từ nguồn ngoài: chỉ giữ mã 3 chữ cái viết hoa với giá trị dương hữu hạn. */
export function cleanRates(raw: unknown): Rates | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Rates = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[A-Z]{3}$/.test(k) && typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
  }
  // phải có USD (=1) và VND thì mới dùng được cho người Việt
  return out.USD === 1 && out.VND ? out : null;
}
