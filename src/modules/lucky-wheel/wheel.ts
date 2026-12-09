/** Logic của vòng quay may mắn. Thuần: nhận số ngẫu nhiên từ ngoài vào để kiểm thử được. */

export const MAX_ITEMS = 60;

/** Tách danh sách từ ô nhập (mỗi dòng một mục), bỏ dòng trống, cắt khoảng trắng, giới hạn số mục. */
export function parseItems(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}

/**
 * Số ngẫu nhiên an toàn trong [0, 1): dùng crypto của trình duyệt để kết quả công bằng, không đoán trước được.
 * (Math.random có thể bị đoán; khi bốc thăm có thưởng nên dùng nguồn tốt hơn.)
 */
export function secureRandom(): number {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  return (buf[0] * 2 ** 21 + (buf[1] >>> 11)) / 2 ** 53;
}

/** Chọn chỉ số thắng cuộc đều như nhau cho mọi mục. */
export const pickIndex = (n: number, rnd: number = secureRandom()) => Math.min(n - 1, Math.floor(rnd * n));

/**
 * Góc quay cuối cùng (độ, theo chiều kim đồng hồ) để mũi tên cố định ở đỉnh vòng chỉ vào giữa mục `index`.
 * Mục 0 bắt đầu từ đỉnh và chạy theo chiều kim đồng hồ. `spins` là số vòng quay thêm, `jitter` ∈ (-0.45, 0.45)
 * lệch khỏi tâm mục một chút cho tự nhiên (vẫn nằm trong mục).
 */
export function targetAngle(index: number, n: number, current: number, spins = 5, jitter = 0): number {
  const slice = 360 / n;
  const centre = index * slice + slice / 2 + jitter * slice;
  const wanted = (360 - centre) % 360; // góc cần quay để mục đó lên đỉnh
  const base = Math.ceil(current / 360) * 360;
  return base + spins * 360 + wanted;
}

/** Mục đang nằm dưới mũi tên (đỉnh) khi vòng đã quay `angle` độ. */
export function indexAt(angle: number, n: number): number {
  const a = ((360 - (angle % 360)) + 360) % 360;
  return Math.min(n - 1, Math.floor(a / (360 / n)));
}

/** Bảng màu cho các múi; không có hai múi kề nhau cùng màu, kể cả múi cuối với múi đầu. */
export function sliceColors(n: number): string[] {
  const palette = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
  const out = Array.from({ length: n }, (_, i) => palette[i % palette.length]);
  if (n > 1 && out[n - 1] === out[0]) out[n - 1] = palette[(n + 3) % palette.length] === out[n - 2] ? palette[(n + 5) % palette.length] : palette[(n + 3) % palette.length];
  return out;
}

/** Chia mục thành các đội đều nhau (xáo trộn rồi chia vòng tròn). */
export function splitTeams(items: string[], teams: number, rnd: () => number = secureRandom): string[][] {
  const k = Math.max(1, Math.min(teams, items.length || 1));
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const out: string[][] = Array.from({ length: k }, () => []);
  pool.forEach((p, i) => out[i % k].push(p));
  return out;
}
