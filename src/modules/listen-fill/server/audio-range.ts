/**
 * Tính đoạn byte cần trả cho một request HTTP Range của file audio.
 * Tách riêng để route chỉ đọc đúng đoạn đó từ database (không kéo cả file về mỗi lần tua/phát tiếp).
 */

/** Vercel từ chối response lớn hơn ~4.5MB: mỗi đoạn trả tối đa chừng này (trình duyệt tự xin đoạn tiếp theo). */
export const MAX_CHUNK = 4 * 1024 * 1024;

export type AudioSlice = { status: 200 | 206; start: number; end: number } | { status: 416 };

/** `size` là tổng số byte của file. `end` tính cả byte cuối (kiểu HTTP). */
export function resolveAudioRange(header: string | null, size: number): AudioSlice {
  const range = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!range && size <= MAX_CHUNK) return { status: 200, start: 0, end: size - 1 };

  let start = range?.[1] ? Number(range[1]) : 0;
  let end = range?.[2] ? Number(range[2]) : size - 1;
  if (range && !range[1] && range[2]) {
    // "bytes=-500": 500 byte cuối
    start = Math.max(0, size - Number(range[2]));
    end = size - 1;
  }
  if (start >= size || start > end) return { status: 416 };
  end = Math.min(end, size - 1, start + MAX_CHUNK - 1);
  return { status: 206, start, end };
}
