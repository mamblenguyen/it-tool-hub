/** Đổi qua lại giữa HEX, RGB, HSL. Thuần, không đụng giao diện. */
export type Rgb = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** "#abc", "abc", "#aabbcc" → Rgb; sai định dạng → null. */
export function parseHex(input: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export const toHex = ({ r, g, b }: Rgb) => `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("")}`;

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [R, G, B] = [r, g, b].map((v) => clamp(v, 0, 255) / 255);
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: Math.round((h * 60 + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const S = clamp(s, 0, 100) / 100;
  const L = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + (((h % 360) + 360) % 360) / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
}

export const rgbString = ({ r, g, b }: Rgb) => `rgb(${r}, ${g}, ${b})`;
export const hslString = ({ h, s, l }: Hsl) => `hsl(${h}, ${s}%, ${l}%)`;

/** Đọc "rgb(1,2,3)" hoặc "1, 2, 3". */
export function parseRgb(input: string): Rgb | null {
  const m = /^(?:rgb\(\s*)?(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*\)?$/i.exec(input.trim());
  if (!m) return null;
  const [r, g, b] = [+m[1], +m[2], +m[3]];
  return r > 255 || g > 255 || b > 255 ? null : { r, g, b };
}

/** "hsl(210, 50%, 40%)" hoặc "210 50 40". */
export function parseHsl(input: string): Hsl | null {
  const m = /^(?:hsl\(\s*)?(\d{1,3})\s*[, ]\s*(\d{1,3})%?\s*[, ]\s*(\d{1,3})%?\s*\)?$/i.exec(input.trim());
  if (!m) return null;
  const [h, s, l] = [+m[1], +m[2], +m[3]];
  return h > 360 || s > 100 || l > 100 ? null : { h, s, l };
}

/** Độ sáng tương đối theo WCAG, dùng để chọn chữ đen hay trắng đặt lên màu này. */
export function luminance({ r, g, b }: Rgb): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};

export const readableText = (bg: Rgb): "#000000" | "#ffffff" => (contrast(bg, { r: 0, g: 0, b: 0 }) >= contrast(bg, { r: 255, g: 255, b: 255 }) ? "#000000" : "#ffffff");

/** Bảng phối màu quanh một màu gốc: bổ sung, tương tự, bộ ba. */
export function harmonies(base: Rgb) {
  const { h, s, l } = rgbToHsl(base);
  const at = (deg: number) => toHex(hslToRgb({ h: (h + deg + 360) % 360, s, l }));
  return {
    "Bổ sung": [at(0), at(180)],
    "Tương tự": [at(-30), at(0), at(30)],
    "Bộ ba": [at(0), at(120), at(240)],
  };
}

/** Dải sắc độ từ tối đến sáng (cùng tông). */
export const shades = (base: Rgb, n = 9) => {
  const { h, s } = rgbToHsl(base);
  return Array.from({ length: n }, (_, i) => toHex(hslToRgb({ h, s, l: Math.round(10 + (80 * i) / (n - 1)) })));
};
