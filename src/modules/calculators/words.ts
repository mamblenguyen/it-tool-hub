/** Đọc số thành chữ tiếng Việt (viết phiếu thu, hợp đồng, séc). Thuần. */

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

/** Chuỗi chỉ gồm chữ số (cho phép dấu chấm, dấu cách ngăn nghìn) → chữ. Null nếu sai hoặc quá dài. */
export function numberToWords(input: string): string | null {
  const t = input.trim().replace(/[.\s]/g, "");
  if (!/^-?\d+$/.test(t)) return null;
  const negative = t.startsWith("-");
  const digits = t.replace("-", "").replace(/^0+(?=\d)/, "");
  if (digits.length > MAX_DIGITS) return null;
  if (digits === "0") return "không";
  return `${negative ? "âm " : ""}${read(digits, false)}`;
}

/** Viết hoa chữ đầu và thêm "đồng" như trên chứng từ. */
export function moneyToWords(input: string): string | null {
  const words = numberToWords(input);
  return words === null ? null : `${words[0].toUpperCase()}${words.slice(1)} đồng`;
}
