/** Bàn phím ảo (US QWERTY): phím cần bấm cho ký tự kế tiếp, có cần giữ Shift không. */

export type KeyDef = { id: string; label: string; width?: number };

export const KEYBOARD_ROWS: KeyDef[][] = [
  [..."`1234567890-=".split("").map((k) => ({ id: k, label: k })), { id: "Backspace", label: "⌫", width: 2 }],
  [{ id: "Tab", label: "Tab", width: 1.5 }, ..."qwertyuiop[]".split("").map((k) => ({ id: k, label: k.toUpperCase() })), { id: "\\", label: "\\", width: 1.5 }],
  [{ id: "Caps", label: "Caps", width: 1.8 }, ..."asdfghjkl;'".split("").map((k) => ({ id: k, label: k.toUpperCase() })), { id: "Enter", label: "Enter", width: 2.2 }],
  [{ id: "ShiftLeft", label: "Shift", width: 2.4 }, ..."zxcvbnm,./".split("").map((k) => ({ id: k, label: k.toUpperCase() })), { id: "ShiftRight", label: "Shift", width: 2.6 }],
  [{ id: " ", label: "", width: 7 }],
];

export const HOME_ROW = new Set(["a", "s", "d", "f", "j", "k", "l", ";"]);

const SHIFTED: Record<string, string> = {
  "~": "`", "!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0", _: "-", "+": "=",
  "{": "[", "}": "]", "|": "\\", ":": ";", '"': "'", "<": ",", ">": ".", "?": "/",
};

/** Tay trái gõ các phím này → Shift bên phải và ngược lại (cách gõ chuẩn 10 ngón). */
const LEFT_HAND = new Set("`12345qwertasdfgzxcvb".split(""));

export function keyForChar(char: string | undefined): { key: string | null; shift: "ShiftLeft" | "ShiftRight" | null } {
  if (!char) return { key: null, shift: null };
  if (char === " ") return { key: " ", shift: null };
  if (char === "\n") return { key: "Enter", shift: null };
  // Chữ có dấu tiếng Việt → phím chữ gốc (bộ gõ Telex/VNI thêm dấu bằng phím khác).
  const base = char.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
  if (SHIFTED[base]) return { key: SHIFTED[base], shift: LEFT_HAND.has(SHIFTED[base]) ? "ShiftRight" : "ShiftLeft" };
  const lower = base.toLowerCase();
  const exists = KEYBOARD_ROWS.some((row) => row.some((k) => k.id === lower));
  if (!exists) return { key: null, shift: null };
  const upper = base !== lower;
  return { key: lower, shift: upper ? (LEFT_HAND.has(lower) ? "ShiftRight" : "ShiftLeft") : null };
}
