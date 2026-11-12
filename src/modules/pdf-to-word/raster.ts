/**
 * Phân tích ảnh trang (RGBA) — thuần tính toán, không dùng DOM để test được.
 * Ảnh "đồ hoạ" là trang được render KHÔNG có chữ (chặn fillText), nên mọi pixel khác nền
 * trên đó là đường kẻ, hình, nền màu…
 */
import type { Segment } from "./model";

export type Rgba = { data: Uint8ClampedArray; width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
type Rgb = [number, number, number];

export function toHex([r, g, b]: Rgb): string {
  return [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

function distanceAt(data: Uint8ClampedArray, i: number, [r, g, b]: Rgb) {
  return Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b));
}

/** Màu nền = màu xuất hiện nhiều nhất (lượng tử hoá 16 mức/kênh) trên một lưới mẫu. */
export function estimateBackground(img: Rgba): Rgb {
  const { data, width, height } = img;
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 40_000)));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const entry = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      entry.n += 1;
      entry.r += data[i];
      entry.g += data[i + 1];
      entry.b += data[i + 2];
      counts.set(key, entry);
    }
  }
  let best = { n: 0, r: 255, g: 255, b: 255 };
  for (const entry of counts.values()) if (entry.n > best.n) best = entry;
  return best.n === 0 ? [255, 255, 255] : [best.r / best.n, best.g / best.n, best.b / best.n];
}

type Group = { a0: number; a1: number; b0: number; b1: number; r: number; g: number; bl: number; n: number };

/**
 * Tìm đoạn thẳng ngang/dọc đậm (đường kẻ bảng, gạch chân, đường kẻ ngang…).
 * Vùng tô đặc dày hơn `maxThicknessPt` bị loại (đó là nền, không phải đường kẻ).
 */
export function detectSegments(img: Rgba, scale: number, bg: Rgb, options: { minLengthPt?: number; maxThicknessPt?: number; darkness?: number } = {}): Segment[] {
  const minLen = Math.max(4, Math.round((options.minLengthPt ?? 8) * scale));
  const maxThick = Math.max(2, Math.round((options.maxThicknessPt ?? 4) * scale));
  const darkness = options.darkness ?? 70;
  const { data, width, height } = img;
  const segments: Segment[] = [];

  const scan = (orientation: "h" | "v") => {
    const outer = orientation === "h" ? height : width;
    const inner = orientation === "h" ? width : height;
    let active: Group[] = [];
    const flush = (group: Group) => {
      const thickness = group.b1 - group.b0 + 1;
      if (thickness > maxThick) return;
      const color = toHex([group.r / group.n, group.g / group.n, group.bl / group.n]);
      const center = (group.b0 + group.b1 + 1) / 2 / scale;
      const start = group.a0 / scale;
      const end = (group.a1 + 1) / scale;
      segments.push(
        orientation === "h"
          ? { orientation, x1: start, x2: end, y1: center, y2: center, thickness: thickness / scale, color }
          : { orientation, y1: start, y2: end, x1: center, x2: center, thickness: thickness / scale, color },
      );
    };

    for (let o = 0; o < outer; o += 1) {
      const runs: Array<{ a0: number; a1: number; r: number; g: number; b: number; n: number }> = [];
      let start = -1;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k <= inner; k += 1) {
        const i = k < inner ? (orientation === "h" ? (o * width + k) * 4 : (k * width + o) * 4) : -1;
        const dark = i >= 0 && distanceAt(data, i, bg) > darkness;
        if (dark) {
          if (start < 0) {
            start = k;
            r = g = b = 0;
          }
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        } else if (start >= 0) {
          if (k - start >= minLen) runs.push({ a0: start, a1: k - 1, r, g, b, n: k - start });
          start = -1;
        }
      }

      const next: Group[] = [];
      for (const run of runs) {
        const match = active.find((group) => {
          const overlap = Math.min(group.a1, run.a1) - Math.max(group.a0, run.a0);
          return group.b1 === o - 1 && overlap >= 0.8 * Math.min(group.a1 - group.a0, run.a1 - run.a0);
        });
        if (match) {
          match.a0 = Math.min(match.a0, run.a0);
          match.a1 = Math.max(match.a1, run.a1);
          match.b1 = o;
          match.r += run.r;
          match.g += run.g;
          match.bl += run.b;
          match.n += run.n;
          if (!next.includes(match)) next.push(match);
        } else {
          next.push({ a0: run.a0, a1: run.a1, b0: o, b1: o, r: run.r, g: run.g, bl: run.b, n: run.n });
        }
      }
      for (const group of active) if (!next.includes(group)) flush(group);
      active = next;
    }
    for (const group of active) flush(group);
  };

  scan("h");
  scan("v");
  return segments;
}

/**
 * Các vùng đồ hoạ (hình, logo, con dấu, nền màu…) trên ảnh không chữ, bỏ qua những vùng
 * đã được dùng làm đường kẻ bảng/gạch chân (`erase`). Kết quả tính bằng pt.
 */
export function findGraphicRegions(img: Rgba, scale: number, bg: Rgb, erase: Rect[] = []): Rect[] {
  const { data, width, height } = img;
  const cell = Math.max(2, Math.round(1.5 * scale));
  const gw = Math.ceil(width / cell);
  const gh = Math.ceil(height / cell);

  const erased = new Uint8Array(width * height);
  for (const rect of erase) {
    const x0 = Math.max(0, Math.floor((rect.x - 0.75) * scale));
    const y0 = Math.max(0, Math.floor((rect.y - 0.75) * scale));
    const x1 = Math.min(width, Math.ceil((rect.x + rect.width + 0.75) * scale));
    const y1 = Math.min(height, Math.ceil((rect.y + rect.height + 0.75) * scale));
    for (let y = y0; y < y1; y += 1) erased.fill(1, y * width + x0, y * width + x1);
  }

  const mask = new Uint8Array(gw * gh);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      if (erased[p]) continue;
      if (distanceAt(data, p * 4, bg) > 24) mask[Math.floor(y / cell) * gw + Math.floor(x / cell)] = 1;
    }
  }

  // Gom các ô gần nhau (cách ≤ 2 ô) thành một vùng.
  const seen = new Uint8Array(gw * gh);
  const regions: Rect[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    let minX = gw;
    let minY = gh;
    let maxX = 0;
    let maxY = 0;
    let count = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const c = stack.pop()!;
      const cx = c % gw;
      const cy = (c - cx) / gw;
      count += 1;
      minX = Math.min(minX, cx);
      maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy);
      maxY = Math.max(maxY, cy);
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const n = ny * gw + nx;
          if (mask[n] && !seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
    }
    const rect = {
      x: (minX * cell) / scale,
      y: (minY * cell) / scale,
      width: (Math.min(width, (maxX + 1) * cell) - minX * cell) / scale,
      height: (Math.min(height, (maxY + 1) * cell) - minY * cell) / scale,
    };
    // Bỏ chấm nhiễu quá nhỏ.
    if (count >= 2 && rect.width * rect.height >= 6 && Math.max(rect.width, rect.height) >= 2) regions.push(rect);
  }

  return mergeOverlapping(regions);
}

function mergeOverlapping(rects: Rect[]): Rect[] {
  const list = rects.map((r) => ({ ...r }));
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        if (a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height) {
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          list[i] = { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
          list.splice(j, 1);
          changed = true;
          break outer;
        }
      }
    }
  }
  return list;
}

/**
 * Màu chữ: so ảnh đầy đủ với ảnh không chữ trong khung của chữ, lấy trung bình các pixel
 * khác biệt nhiều nhất (chính là nét chữ).
 */
export function sampleTextColor(full: Rgba, graphics: Rgba, rect: Rect, scale: number): string {
  const { width, height } = full;
  const x0 = Math.max(0, Math.floor(rect.x * scale));
  const y0 = Math.max(0, Math.floor(rect.y * scale));
  const x1 = Math.min(width, Math.ceil((rect.x + rect.width) * scale));
  const y1 = Math.min(height, Math.ceil((rect.y + rect.height) * scale));
  let maxDiff = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      const diff = distanceAt(full.data, i, [graphics.data[i], graphics.data[i + 1], graphics.data[i + 2]]);
      if (diff > maxDiff) maxDiff = diff;
    }
  }
  if (maxDiff < 40) return "000000";

  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      const diff = distanceAt(full.data, i, [graphics.data[i], graphics.data[i + 1], graphics.data[i + 2]]);
      if (diff >= maxDiff * 0.8) {
        r += full.data[i];
        g += full.data[i + 1];
        b += full.data[i + 2];
        n += 1;
      }
    }
  }
  const color: Rgb = [r / n, g / n, b / n];
  // Chữ đen bị khử răng cưa thường ra xám đậm: đưa về đen tuyền.
  if (Math.max(...color) < 60 && Math.max(...color) - Math.min(...color) < 20) return "000000";
  return toHex(color);
}

/** Màu nền của một ô (nếu ô được tô màu đều), bỏ viền 2pt. */
export function sampleFill(img: Rgba, rect: Rect, scale: number, bg: Rgb): string | null {
  const inset = 2;
  const x0 = Math.max(0, Math.floor((rect.x + inset) * scale));
  const y0 = Math.max(0, Math.floor((rect.y + inset) * scale));
  const x1 = Math.min(img.width, Math.ceil((rect.x + rect.width - inset) * scale));
  const y1 = Math.min(img.height, Math.ceil((rect.y + rect.height - inset) * scale));
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;

  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 2000)));
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * img.width + x) * 4;
      const key = ((img.data[i] >> 3) << 10) | ((img.data[i + 1] >> 3) << 5) | (img.data[i + 2] >> 3);
      const entry = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      entry.n += 1;
      entry.r += img.data[i];
      entry.g += img.data[i + 1];
      entry.b += img.data[i + 2];
      counts.set(key, entry);
      total += 1;
    }
  }
  let best = { n: 0, r: 0, g: 0, b: 0 };
  for (const entry of counts.values()) if (entry.n > best.n) best = entry;
  if (best.n < total * 0.6) return null;
  const color: Rgb = [best.r / best.n, best.g / best.n, best.b / best.n];
  if (Math.max(...color.map((v, k) => Math.abs(v - bg[k]))) < 10) return null;
  return toHex(color);
}
