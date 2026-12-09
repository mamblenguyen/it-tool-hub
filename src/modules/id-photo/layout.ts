/** Tính toán cho ảnh thẻ: khổ ảnh, khung cắt, và cách xếp nhiều ảnh lên một tờ in. Thuần, không đụng canvas. */

export type PhotoSize = { id: string; label: string; wMm: number; hMm: number };

/** Các khổ ảnh thẻ thông dụng ở Việt Nam (rộng × cao, mm). */
export const PHOTO_SIZES: readonly PhotoSize[] = [
  { id: "3x4", label: "3 × 4 cm", wMm: 30, hMm: 40 },
  { id: "4x6", label: "4 × 6 cm", wMm: 40, hMm: 60 },
  { id: "2x3", label: "2 × 3 cm", wMm: 20, hMm: 30 },
  { id: "35x45", label: "3,5 × 4,5 cm (hộ chiếu)", wMm: 35, hMm: 45 },
  { id: "5x5", label: "5 × 5 cm (visa Mỹ)", wMm: 50, hMm: 50 },
];

/** Khổ giấy in ảnh. 10×15 cm là khổ ảnh phổ biến ở tiệm in. */
export type Paper = { id: string; label: string; wMm: number; hMm: number };
export const PAPERS: readonly Paper[] = [
  { id: "10x15", label: "10 × 15 cm (khổ ảnh)", wMm: 100, hMm: 150 },
  { id: "a6", label: "A6 (10,5 × 14,8 cm)", wMm: 105, hMm: 148 },
  { id: "a4", label: "A4 (21 × 29,7 cm)", wMm: 210, hMm: 297 },
];

export const DPI = 300;
export const mmToPx = (mm: number, dpi = DPI) => Math.round((mm / 25.4) * dpi);

export type Placement = { x: number; y: number; w: number; h: number };

/**
 * Xếp ảnh thẻ thành lưới trên tờ giấy (đơn vị mm), căn giữa. `gap` là khoảng cắt giữa các ảnh,
 * `margin` là lề tờ giấy. Thử cả hai chiều giấy (dọc / ngang) và lấy chiều xếp được nhiều ảnh hơn.
 */
export function sheetLayout(photo: { wMm: number; hMm: number }, paper: { wMm: number; hMm: number }, opts: { gap?: number; margin?: number } = {}) {
  const gap = opts.gap ?? 2;
  const margin = opts.margin ?? 4;
  const fit = (pw: number, ph: number) => {
    const cols = Math.max(0, Math.floor((pw - 2 * margin + gap) / (photo.wMm + gap)));
    const rows = Math.max(0, Math.floor((ph - 2 * margin + gap) / (photo.hMm + gap)));
    return { cols, rows, count: cols * rows };
  };
  const portrait = fit(paper.wMm, paper.hMm);
  const landscape = fit(paper.hMm, paper.wMm);
  const land = landscape.count > portrait.count;
  const sheet = land ? { wMm: paper.hMm, hMm: paper.wMm } : { wMm: paper.wMm, hMm: paper.hMm };
  const { cols, rows } = land ? landscape : portrait;
  const usedW = cols * photo.wMm + (cols - 1) * gap;
  const usedH = rows * photo.hMm + (rows - 1) * gap;
  const x0 = (sheet.wMm - usedW) / 2;
  const y0 = (sheet.hMm - usedH) / 2;
  const places: Placement[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) places.push({ x: x0 + c * (photo.wMm + gap), y: y0 + r * (photo.hMm + gap), w: photo.wMm, h: photo.hMm });
  return { sheet, cols, rows, count: places.length, places, landscape: land };
}

/**
 * Khung cắt cho ảnh thẻ theo tỉ lệ w:h, đặt quanh chủ thể (hộp bao của vùng không trong suốt).
 * Chủ thể chiếm khoảng `fill` chiều cao khung, phần đầu cách mép trên một khoảng nhỏ.
 * Trả về khung trong tọa độ ảnh gốc, có thể vượt ra ngoài ảnh (khi đó phần thiếu được lót nền).
 */
export function portraitCrop(subject: { x: number; y: number; w: number; h: number }, ratio: number, fill = 0.78) {
  const h = subject.h / fill;
  const w = h * ratio;
  const cx = subject.x + subject.w / 2;
  const top = subject.y - h * 0.08;
  return { x: cx - w / 2, y: top, w, h };
}

/** Hộp bao của vùng có alpha ≥ ngưỡng. Null khi không có chủ thể. */
export function alphaBounds(alpha: Uint8ClampedArray, width: number, height: number, threshold = 128) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] >= threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export const BACKGROUNDS = [
  { id: "white", label: "Trắng", color: "#ffffff" },
  { id: "blue", label: "Xanh (nền ảnh thẻ)", color: "#3b82c4" },
  { id: "lightblue", label: "Xanh nhạt", color: "#bcd8f2" },
  { id: "red", label: "Đỏ", color: "#d62828" },
  { id: "gray", label: "Xám nhạt", color: "#e5e7eb" },
] as const;
