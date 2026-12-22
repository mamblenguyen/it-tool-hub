/** Máy tính bỏ túi: tự phân tích biểu thức, không dùng eval. Thuần, không đụng giao diện. */

export type AngleMode = "deg" | "rad";

type Value = { v: number; percent: boolean };

const FUNCS = ["sqrt", "sin", "cos", "tan", "log", "ln"] as const;
type Func = (typeof FUNCS)[number];

/** Chấp nhận cả ký hiệu người dùng hay gõ: × ÷ − √ π và dấu phẩy thập phân. */
const normalize = (s: string) =>
  s.toLowerCase().replace(/\s/g, "").replace(/[×x]/g, "*").replace(/[÷:]/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt").replace(/π/g, "pi").replace(/,/g, ".");

function tokenize(input: string): string[] | null {
  const s = normalize(input);
  const re = /\d+(\.\d*)?|\.\d+|sqrt|sin|cos|tan|log|ln|pi|e|[-+*/^()!%]/y;
  const out: string[] = [];
  while (re.lastIndex < s.length) {
    const m = re.exec(s);
    if (!m) return null;
    out.push(m[0]);
  }
  return out;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/**
 * Tính một biểu thức; null nếu sai cú pháp hoặc kết quả không xác định (chia cho 0, căn số âm…).
 * "%" theo thói quen máy tính cầm tay: 200 + 10% = 220, 200 × 10% = 20. Ngoặc đóng còn thiếu ở cuối được tự bù.
 */
export function evaluate(expression: string, angle: AngleMode = "deg"): number | null {
  const tokens = tokenize(expression);
  if (!tokens || tokens.length === 0 || tokens.length > 500) return null;
  let i = 0;
  let failed = false;
  const peek = () => tokens[i];
  const fail = (): Value => {
    failed = true;
    i = tokens.length;
    return { v: NaN, percent: false };
  };
  const plain = (v: number): Value => ({ v, percent: false });

  const toRad = (x: number) => (angle === "deg" ? (x * Math.PI) / 180 : x);
  const apply = (f: Func, x: number): number => {
    if (f === "sqrt") return Math.sqrt(x);
    if (f === "log") return Math.log10(x);
    if (f === "ln") return Math.log(x);
    if (f === "sin") return Math.sin(toRad(x));
    if (f === "cos") return Math.cos(toRad(x));
    // tan 90° không xác định, không trả về một số khổng lồ do sai số
    return Math.abs(Math.cos(toRad(x))) < 1e-12 ? NaN : Math.tan(toRad(x));
  };

  function primary(): Value {
    const t = tokens![i++];
    if (t === undefined) return fail();
    if (t === "(") {
      const inner = expr();
      if (peek() === ")") i++;
      else if (i < tokens!.length) return fail();
      return plain(inner.v);
    }
    if (t === "pi") return plain(Math.PI);
    if (t === "e") return plain(Math.E);
    if ((FUNCS as readonly string[]).includes(t)) return plain(apply(t as Func, unary().v));
    return /^[\d.]/.test(t) ? plain(Number(t)) : fail();
  }

  function postfix(): Value {
    let x = primary();
    for (;;) {
      if (peek() === "!") {
        i++;
        x = plain(factorial(x.v));
      } else if (peek() === "%") {
        i++;
        x = { v: x.v / 100, percent: true };
      } else return x;
    }
  }

  function power(): Value {
    const base = postfix();
    if (peek() !== "^") return base;
    i++;
    return plain(base.v ** unary().v);
  }

  // dấu âm đứng trước lũy thừa: -2^2 = -4
  function unary(): Value {
    if (peek() === "-") {
      i++;
      const x = unary();
      return { v: -x.v, percent: x.percent };
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return power();
  }

  function term(): Value {
    let x = unary();
    for (;;) {
      const t = peek();
      if (t === "*" || t === "/") {
        i++;
        const y = unary();
        x = plain(t === "*" ? x.v * y.v : x.v / y.v);
      } else if (t !== undefined && /^(\(|pi|e|sqrt|sin|cos|tan|log|ln)$/.test(t)) {
        x = plain(x.v * unary().v); // nhân ngầm: 2π, 3(4+1)
      } else return x;
    }
  }

  function expr(): Value {
    let x = term();
    while (peek() === "+" || peek() === "-") {
      const sign = tokens![i++] === "+" ? 1 : -1;
      const y = term();
      x = plain(x.v + sign * (y.percent ? x.v * y.v : y.v));
    }
    return x;
  }

  const result = expr();
  if (failed || i < tokens.length || !Number.isFinite(result.v)) return null;
  return result.v;
}

/** Bỏ sai số dấu phẩy động (0,1 + 0,2 = 0,3) và hiện theo kiểu Việt Nam. */
export function formatResult(n: number): string {
  const clean = Math.abs(n) < 1e-12 ? 0 : Number(n.toPrecision(12));
  if (clean !== 0 && (Math.abs(clean) >= 1e15 || Math.abs(clean) < 1e-9)) return clean.toExponential(8).replace(/\.?0+e/, "e").replace(".", ",");
  return clean.toLocaleString("vi-VN", { maximumFractionDigits: 10 });
}

/** Kết quả ở dạng gõ tiếp được (không có dấu ngăn nghìn). */
export const toInput = (n: number) => String(Math.abs(n) < 1e-12 ? 0 : Number(n.toPrecision(12))).replace(/e\+?(-?\d+)/, "*10^($1)").replace(/\./g, ",");
