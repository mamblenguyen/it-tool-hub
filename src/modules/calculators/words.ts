/** Đọc số thành chữ tiếng Việt và tiếng Anh (viết phiếu thu, hợp đồng, hóa đơn). Thuần. */

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

/** Một nhóm ba chữ số. `full`: đằng trước còn nhóm khác nên phải đọc cả "không trăm", "linh". */
function triple(n: number, full: boolean): string {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const out: string[] = [];
  if (h > 0 || full) out.push(DIGITS[h], "trăm");
  if (t === 0) {
    if (u > 0) out.push(...(out.length ? ["linh"] : []), DIGITS[u]);
  } else {
    out.push(...(t === 1 ? ["mười"] : [DIGITS[t], "mươi"]));
    if (u === 1 && t > 1) out.push("mốt");
    else if (u === 4 && t > 1) out.push("tư");
    else if (u === 5) out.push("lăm");
    else if (u > 0) out.push(DIGITS[u]);
  }
  return out.join(" ");
}

/** `digits` không có số 0 thừa ở đầu (trừ khi đang đọc phần đuôi, lúc đó `full` = true). */
function read(digits: string, full: boolean): string {
  if (digits.length > 9) {
    const head = digits.slice(0, -9);
    const tail = digits.slice(-9);
    const rest = /^0+$/.test(tail) ? "" : ` ${read(tail, true)}`;
    return `${read(head, full)} tỷ${rest}`;
  }
  const n = Number(digits);
  const parts = [Math.floor(n / 1_000_000), Math.floor(n / 1000) % 1000, n % 1000];
  const units = [" triệu", " nghìn", ""];
  const out: string[] = [];
  let started = full;
  parts.forEach((p, i) => {
    if (p === 0) return;
    out.push(triple(p, started) + units[i]);
    started = true;
  });
  return out.join(" ");
}

export const MAX_DIGITS = 18;
export const MAX_DECIMALS = 6;

export type Unit = "none" | "vnd" | "usd" | "eur" | "m2" | "kg";

export const UNITS: { id: Unit; label: string }[] = [
  { id: "vnd", label: "Đồng (VND)" },
  { id: "usd", label: "Đô la Mỹ (USD)" },
  { id: "eur", label: "Euro (EUR)" },
  { id: "m2", label: "Mét vuông (m²)" },
  { id: "kg", label: "Ki-lô-gam (kg)" },
  { id: "none", label: "Không đơn vị" },
];

export const isCurrency = (unit: Unit) => unit === "vnd" || unit === "usd" || unit === "eur";

const VI_UNIT: Record<Unit, string> = { none: "", vnd: "đồng", usd: "đô la Mỹ", eur: "euro", m2: "mét vuông", kg: "ki-lô-gam" };
/** [số ít, số nhiều] */
const EN_UNIT: Record<Unit, [string, string]> = {
  none: ["", ""],
  vnd: ["Vietnamese dong", "Vietnamese dong"],
  usd: ["US dollar", "US dollars"],
  eur: ["euro", "euros"],
  m2: ["square metre", "square metres"],
  kg: ["kilogram", "kilograms"],
};

type Parsed = { negative: boolean; int: string; frac: string };

/**
 * Cách viết của Việt Nam: dấu chấm (hoặc dấu cách) ngăn nghìn, dấu phẩy ngăn phần lẻ.
 * Dấu chấm đặt sai chỗ (vd "3.5") bị từ chối, để không lặng lẽ đọc thành "ba mươi lăm".
 */
export function parseNumber(input: string): Parsed | null {
  const m = /^(-?)(\d+|\d{1,3}(?:[.\s]\d{3})+)(?:,(\d+))?$/.exec(input.trim());
  if (!m) return null;
  const int = m[2].replace(/[.\s]/g, "").replace(/^0+(?=\d)/, "");
  const frac = (m[3] ?? "").replace(/0+$/, "");
  if (int.length > MAX_DIGITS || frac.length > MAX_DECIMALS) return null;
  return { negative: m[1] === "-" && (int !== "0" || frac !== ""), int, frac };
}

const viInt = (int: string) => (int === "0" ? "không" : read(int, false));

/** Phần sau dấu phẩy: tối đa 3 chữ số thì đọc như một số (các số 0 đứng đầu đọc riêng), dài hơn đọc từng chữ số. */
function viFraction(frac: string): string {
  if (frac.length > 3) return [...frac].map((d) => DIGITS[Number(d)]).join(" ");
  const zeros = frac.length - frac.replace(/^0+/, "").length;
  return [...Array<string>(zeros).fill("không"), viInt(frac.slice(zeros))].join(" ");
}

const EN_SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const EN_SCALES = ["", " thousand", " million", " billion", " trillion", " quadrillion"];

function enTriple(n: number): string {
  const out: string[] = [];
  if (n >= 100) out.push(EN_SMALL[Math.floor(n / 100)], "hundred");
  const rest = n % 100;
  if (rest >= 20) out.push(EN_TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${EN_SMALL[rest % 10]}` : ""));
  else if (rest > 0) out.push(EN_SMALL[rest]);
  return out.join(" ");
}

function enInt(int: string): string {
  if (int === "0") return "zero";
  const out: string[] = [];
  for (let end = int.length, scale = 0; end > 0; end -= 3, scale++) {
    const n = Number(int.slice(Math.max(0, end - 3), end));
    if (n) out.unshift(enTriple(n) + EN_SCALES[scale]);
  }
  return out.join(" ");
}

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

export type ReadOptions = { unit?: Unit; lang?: "vi" | "en"; /** thêm "chẵn" / "only", chỉ cho số tiền không lẻ */ even?: boolean };

/** Đọc một số kèm đơn vị. Có đơn vị thì viết hoa chữ đầu như trên chứng từ. Null nếu nhập sai hoặc quá dài. */
export function readNumber(input: string, { unit = "none", lang = "vi", even = false }: ReadOptions = {}): string | null {
  const n = parseNumber(input);
  if (!n) return null;
  // tiền đô, euro lẻ tối đa 2 chữ số thì đọc thành xu
  const cents = (unit === "usd" || unit === "eur") && n.frac.length > 0 && n.frac.length <= 2 ? Number(n.frac.padEnd(2, "0")) : 0;
  const decimals = cents ? "" : n.frac;
  let out: string;
  if (lang === "vi") {
    out = viInt(n.int);
    if (decimals) out += ` phẩy ${viFraction(decimals)}`;
    if (VI_UNIT[unit]) out += ` ${VI_UNIT[unit]}`;
    if (cents) out += ` và ${viInt(String(cents))} xu`;
    if (even && isCurrency(unit) && !n.frac) out += " chẵn";
    if (n.negative) out = `âm ${out}`;
  } else {
    out = enInt(n.int);
    if (decimals) out += ` point ${[...decimals].map((d) => EN_SMALL[Number(d)]).join(" ")}`;
    const [one, many] = EN_UNIT[unit];
    if (one) out += ` ${n.int === "1" && !decimals ? one : many}`;
    if (cents) out += ` and ${enInt(String(cents))} ${cents === 1 ? "cent" : "cents"}`;
    if (even && isCurrency(unit) && !n.frac) out += " only";
    if (n.negative) out = `minus ${out}`;
  }
  return unit === "none" ? out : capitalize(out);
}

/** Chỉ đọc số, không đơn vị. */
export const numberToWords = (input: string) => readNumber(input);

/** Viết hoa chữ đầu và thêm "đồng" như trên chứng từ. */
export const moneyToWords = (input: string) => readNumber(input, { unit: "vnd" });
