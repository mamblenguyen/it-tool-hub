// Chia ảnh thành các mảnh để phóng to từng phần (tránh tràn bộ nhớ GPU / trình duyệt).
// Mỗi mảnh có "lõi" (vùng được ghi vào ảnh kết quả, các lõi phủ kín ảnh và không chồng nhau) và "đầu vào" = lõi nới rộng
// `pad` px mỗi phía (để mô hình nhìn thấy ngữ cảnh → không lộ đường nối giữa các mảnh).

export type Rect = { x: number; y: number; w: number; h: number };
export type Tile = { core: Rect; input: Rect };

export function planTiles(width: number, height: number, tile: number, pad: number): Tile[] {
  if (width <= 0 || height <= 0) return [];
  const size = Math.max(16, Math.floor(tile));
  const tiles: Tile[] = [];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const core = { x, y, w: Math.min(size, width - x), h: Math.min(size, height - y) };
      const ix = Math.max(0, x - pad);
      const iy = Math.max(0, y - pad);
      const input = { x: ix, y: iy, w: Math.min(width, x + core.w + pad) - ix, h: Math.min(height, y + core.h + pad) - iy };
      tiles.push({ core, input });
    }
  }
  return tiles;
}

/** Kích thước ảnh kết quả có vượt giới hạn cạnh dài không. */
export const upscaledSize = (width: number, height: number, scale: number) => ({ width: Math.round(width * scale), height: Math.round(height * scale) });

/** Kích thước thu nhỏ giữ tỉ lệ để cạnh dài ≤ max (không phóng to). */
export function fitWithin(width: number, height: number, max: number) {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
