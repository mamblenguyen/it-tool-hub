// Sửa chữ trên ảnh (banner, poster…) chính xác từng pixel — KHÔNG dùng AI vẽ lại, vì mô hình khuếch tán không viết đúng chữ.
// 1) Xoá chữ cũ: lấp vùng khoanh bằng màu nội suy từ viền xung quanh (giữ được nền trơn / chuyển màu).
// 2) Vẽ chữ mới bằng font thật (tiếng Việt có dấu), tự co cỡ cho vừa khung.

export type Box = { x: number; y: number; w: number; h: number };
export type Rgb = [number, number, number];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Chuẩn hoá khung (w/h dương, nằm trong ảnh, tối thiểu 4 px). */
export function normalizeBox(b: Box, width: number, height: number): Box {
  let { x, y, w, h } = b;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  x = clamp(Math.round(x), 0, width - 1);
  y = clamp(Math.round(y), 0, height - 1);
  w = clamp(Math.round(w), 4, width - x);
  h = clamp(Math.round(h), 4, height - y);
  return { x, y, w, h };
}

const px = (d: ArrayLike<number>, width: number, x: number, y: number): Rgb => {
  const i = (y * width + x) * 4;
  return [d[i], d[i + 1], d[i + 2]];
};

/**
 * Lấp vùng `box` (ghi đè `data` RGBA) bằng nền nội suy từ viền: mỗi điểm = trung bình của nội suy ngang (cột trái → phải)
 * và dọc (hàng trên → dưới), lấy mẫu `ring` px bên ngoài khung (trung vị để bỏ qua nét chữ chạm viền).
 */
export function fillFromBorder(data: Uint8ClampedArray, width: number, height: number, box: Box, ring = 3) {
  const { x, y, w, h } = box;
  const sample = (sx: number, sy: number, dx: number, dy: number): Rgb => {
    const vals: Rgb[] = [];
    for (let k = 1; k <= ring; k++) {
      const cx = clamp(sx + dx * k, 0, width - 1);
      const cy = clamp(sy + dy * k, 0, height - 1);
      vals.push(px(data, width, cx, cy));
    }
    return [0, 1, 2].map((c) => median(vals.map((v) => v[c]))) as Rgb;
  };
  const left = Array.from({ length: h }, (_, j) => sample(x, y + j, -1, 0));
  const right = Array.from({ length: h }, (_, j) => sample(x + w - 1, y + j, 1, 0));
  const top = Array.from({ length: w }, (_, i) => sample(x + i, y, 0, -1));
  const bottom = Array.from({ length: w }, (_, i) => sample(x + i, y + h - 1, 0, 1));
  for (let j = 0; j < h; j++) {
    const ty = h === 1 ? 0 : j / (h - 1);
    for (let i = 0; i < w; i++) {
      const tx = w === 1 ? 0 : i / (w - 1);
      const o = ((y + j) * width + x + i) * 4;
      for (let c = 0; c < 3; c++) {
        const horiz = left[j][c] * (1 - tx) + right[j][c] * tx;
        const vert = top[i][c] * (1 - ty) + bottom[i][c] * ty;
        data[o + c] = (horiz + vert) / 2;
      }
      data[o + 3] = 255;
    }
  }
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Màu nền (trung vị viền khung) và màu chữ (nhóm điểm ảnh khác nền nhiều nhất trong khung). */
export function detectColors(data: ArrayLike<number>, width: number, box: Box): { background: Rgb; text: Rgb } {
  const edge: Rgb[] = [];
  for (let i = 0; i < box.w; i++) edge.push(px(data, width, box.x + i, box.y), px(data, width, box.x + i, box.y + box.h - 1));
  for (let j = 0; j < box.h; j++) edge.push(px(data, width, box.x, box.y + j), px(data, width, box.x + box.w - 1, box.y + j));
  const background: Rgb = [0, 1, 2].map((c) => median(edge.map((p) => p[c]))) as Rgb;
  const inner: { p: Rgb; d: number }[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((box.w * box.h) / 20000)));
  for (let j = 0; j < box.h; j += step) for (let i = 0; i < box.w; i += step) {
    const p = px(data, width, box.x + i, box.y + j);
    inner.push({ p, d: dist(p, background) });
  }
  inner.sort((a, b) => b.d - a.d);
  const top = inner.slice(0, Math.max(1, Math.round(inner.length * 0.08)));
  const text: Rgb = [0, 1, 2].map((c) => median(top.map((t) => t.p[c]))) as Rgb;
  // khung không có chữ rõ (khác nền quá ít) → chữ trắng / đen tương phản
  if (dist(text, background) < 40) return { background, text: luminance(background) > 140 ? [17, 17, 17] : [255, 255, 255] };
  return { background, text };
}

export const luminance = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;
export const toHex = (c: Rgb) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;

/**
 * Cỡ chữ lớn nhất (px) để mọi dòng vừa khung. `measure(size)` trả về độ rộng dòng dài nhất ở cỡ đó.
 * Chiều cao một dòng ≈ size × lineHeight.
 */
export function fitFontSize(measure: (size: number) => number, box: Box, lines: number, lineHeight = 1.15, padding = 0.04): number {
  const maxW = box.w * (1 - 2 * padding);
  const maxH = box.h * (1 - 2 * padding);
  let lo = 4;
  let hi = Math.max(4, Math.floor(maxH / (lines * lineHeight)));
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(mid) <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
