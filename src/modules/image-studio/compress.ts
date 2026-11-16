/**
 * Nén ảnh "thông minh": giảm dung lượng mà không làm giảm chất lượng nhìn thấy được.
 *
 * - Tìm mức quality THẤP NHẤT mà ảnh nén lại vẫn giống ảnh gốc (đo bằng SSIM trên các
 *   vùng ảnh ở độ phân giải thật), thay vì nén cứng ở một mức cố định — nén cứng 0.92
 *   một ảnh JPEG gốc ~0.8 vừa làm file to ra vừa làm ảnh xấu đi.
 * - JPEG không chỉnh sửa gì: bỏ metadata/ảnh preview nhúng trực tiếp trên byte, KHÔNG
 *   mã hoá lại → giảm dung lượng mà điểm ảnh giữ nguyên 100%.
 * - Không bao giờ trả về file lớn hơn file gốc khi ảnh không bị chỉnh sửa.
 */

export type SmartCompressionMode = "lossless" | "quality" | "maximum";
type EncodeMime = "image/jpeg" | "image/png" | "image/webp";

/** Ngưỡng SSIM (độ giống ảnh gốc) tối thiểu cho từng chế độ. */
export const SSIM_TARGETS: Record<SmartCompressionMode, number> = {
  lossless: 0.995, // gần như không phân biệt được (JPEG không thể lossless thật)
  quality: 0.985, // không thấy khác biệt bằng mắt thường
  maximum: 0.965, // nén mạnh, khác biệt rất nhỏ
};

const MIN_QUALITY: Record<SmartCompressionMode, number> = { lossless: 0.8, quality: 0.5, maximum: 0.35 };

// ---------------------------------------------------------------------------
// SSIM
// ---------------------------------------------------------------------------

/** Chuyển RGBA → độ sáng (luma BT.601). */
export function rgbaToLuma(data: Uint8ClampedArray | Uint8Array, width: number, height: number): Float32Array {
  const luma = new Float32Array(width * height);
  for (let i = 0, p = 0; i < luma.length; i += 1, p += 4) {
    luma[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  return luma;
}

/** SSIM trung bình trên các cửa sổ 8×8 không chồng lấn (1 = giống hệt). */
export function ssimLuma(a: Float32Array, b: Float32Array, width: number, height: number, windowSize = 8): number {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  let total = 0;
  let count = 0;
  for (let y0 = 0; y0 + windowSize <= height; y0 += windowSize) {
    for (let x0 = 0; x0 + windowSize <= width; x0 += windowSize) {
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = y0; y < y0 + windowSize; y += 1) {
        const row = y * width;
        for (let x = x0; x < x0 + windowSize; x += 1) {
          const va = a[row + x];
          const vb = b[row + x];
          sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb;
        }
      }
      const n = windowSize * windowSize;
      const ma = sa / n, mb = sb / n;
      const va = saa / n - ma * ma, vb = sbb / n - mb * mb, cov = sab / n - ma * mb;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count += 1;
    }
  }
  return count === 0 ? 1 : total / count;
}

/** Chọn tối đa 5 vùng (tâm + 4 góc phần tư) ở độ phân giải thật để so sánh — nhanh với cả ảnh 70MP. */
export function pickSampleTiles(width: number, height: number, tile = 512) {
  const tw = Math.min(tile, width);
  const th = Math.min(tile, height);
  if (tw * th >= width * height * 0.6) return [{ x: 0, y: 0, width, height }];
  const centers: Array<[number, number]> = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  return centers.map(([cx, cy]) => ({
    x: Math.max(0, Math.min(width - tw, Math.round(width * cx - tw / 2))),
    y: Math.max(0, Math.min(height - th, Math.round(height * cy - th / 2))),
    width: tw,
    height: th,
  }));
}

// ---------------------------------------------------------------------------
// JPEG: bỏ metadata không cần mã hoá lại
// ---------------------------------------------------------------------------

/** Đọc thẻ Orientation (0x0112) trong segment EXIF APP1. Trả về 1 nếu không có. */
export function readExifOrientation(segment: Uint8Array): number {
  // segment = dữ liệu sau 2 byte độ dài: "Exif\0\0" + TIFF
  if (segment.length < 14 || String.fromCharCode(...segment.subarray(0, 4)) !== "Exif") return 1;
  const tiff = segment.subarray(6);
  const little = tiff[0] === 0x49;
  const u16 = (o: number) => (little ? tiff[o] | (tiff[o + 1] << 8) : (tiff[o] << 8) | tiff[o + 1]);
  const u32 = (o: number) => (little ? (tiff[o] | (tiff[o + 1] << 8) | (tiff[o + 2] << 16)) + tiff[o + 3] * 2 ** 24 : tiff[o] * 2 ** 24 + ((tiff[o + 1] << 16) | (tiff[o + 2] << 8) | tiff[o + 3]));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return 1;
  const entries = u16(ifd);
  for (let i = 0; i < entries; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) break;
    if (u16(entry) === 0x0112) return u16(entry + 8) || 1;
  }
  return 1;
}

/** Tạo segment EXIF tối thiểu chỉ chứa Orientation (để ảnh xoay đúng khi bỏ EXIF). */
function minimalOrientationExif(orientation: number): Uint8Array {
  // prettier-ignore
  const body = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // TIFF big-endian, IFD0 @ 8
    0x00, 0x01, // 1 entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation & 0xff, 0x00, 0x00, // Orientation SHORT
    0x00, 0x00, 0x00, 0x00, // next IFD = 0
  ];
  const length = body.length + 2;
  return Uint8Array.from([0xff, 0xe1, length >> 8, length & 0xff, ...body]);
}

/**
 * Bỏ EXIF/XMP/IPTC/comment, ảnh thumbnail & ảnh phụ (MPF, motion photo…) nhúng sau EOI.
 * Giữ ICC profile (màu chuẩn), Adobe APP14 (cần cho CMYK), JFIF và Orientation.
 * Dữ liệu ảnh nén giữ nguyên byte-by-byte → không mất chất lượng.
 * Trả về null nếu không phải JPEG hợp lệ.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let orientation = 1;
  let pos = 2;

  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return null;
    const marker = bytes[pos + 1];
    if (marker === 0xff) { pos += 1; continue; } // byte đệm
    if (marker === 0xda) {
      // SOS: phần còn lại là dữ liệu ảnh — cắt tại EOI đầu tiên để bỏ ảnh phụ dính phía sau.
      let end = bytes.length;
      for (let i = pos + 2; i + 1 < bytes.length; i += 1) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) { end = i + 2; break; }
      }
      if (orientation !== 1) parts.splice(1, 0, minimalOrientationExif(orientation));
      parts.push(bytes.subarray(pos, end));
      const total = parts.reduce((sum, part) => sum + part.length, 0);
      const out = new Uint8Array(total);
      let offset = 0;
      for (const part of parts) { out.set(part, offset); offset += part.length; }
      return out;
    }
    const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (length < 2 || pos + 2 + length > bytes.length) return null;
    const segment = bytes.subarray(pos, pos + 2 + length);
    const payload = segment.subarray(4);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const tag = String.fromCharCode(...payload.subarray(0, 12));

    let keep = true;
    if (marker === 0xe1) {
      if (tag.startsWith("Exif")) orientation = readExifOrientation(payload);
      keep = false;
    } else if (marker === 0xe2) {
      keep = tag.startsWith("ICC_PROFILE");
    } else if (marker === 0xfe) {
      keep = false; // comment
    } else if (isApp) {
      keep = marker === 0xe0 || marker === 0xee; // JFIF / Adobe
    }
    if (keep) parts.push(segment);
    pos += 2 + length;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Encode
// ---------------------------------------------------------------------------

function canvasToBlob(canvas: HTMLCanvasElement, mime: EncodeMime, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Không thể tạo ảnh đầu ra từ canvas."))), mime, quality);
  });
}

function readTiles(source: CanvasImageSource, tiles: ReturnType<typeof pickSampleTiles>) {
  return tiles.map((tile) => {
    const canvas = document.createElement("canvas");
    canvas.width = tile.width;
    canvas.height = tile.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
    ctx.drawImage(source, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
    return rgbaToLuma(ctx.getImageData(0, 0, tile.width, tile.height).data, tile.width, tile.height);
  });
}

async function similarity(reference: Float32Array[], tiles: ReturnType<typeof pickSampleTiles>, blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const candidate = readTiles(bitmap, tiles);
    // Lấy vùng tệ nhất — tránh việc vùng phẳng (bầu trời) che lấp vùng chi tiết bị hỏng.
    return Math.min(...candidate.map((luma, i) => ssimLuma(reference[i], luma, tiles[i].width, tiles[i].height)));
  } finally {
    bitmap.close();
  }
}

export type EncodeResult = { blob: Blob; mimeType: EncodeMime; quality: number | null; ssim: number | null; note: string };

export type SmartEncodeInput = {
  canvas: HTMLCanvasElement;
  mimeType: EncodeMime;
  mode: SmartCompressionMode;
  /** Mức quality tối đa người dùng cho phép (thanh trượt). */
  maxQuality: number;
  original: File;
  /** true nếu ảnh không bị resize/crop/chỉnh màu/xoay/watermark — có thể dùng lại file gốc. */
  untouched: boolean;
  stripMetadata: boolean;
};

export async function smartEncode(input: SmartEncodeInput): Promise<EncodeResult> {
  const { canvas, mimeType, mode, original, untouched, stripMetadata } = input;
  const sameFormat = original.type === mimeType || (mimeType === "image/jpeg" && /\.jpe?g$/i.test(original.name));

  // Ảnh JPEG không chỉnh sửa → không mã hoá lại, chỉ bỏ metadata trên byte (0% mất chất lượng).
  let passthrough: Blob | null = null;
  if (untouched && sameFormat) {
    if (mimeType === "image/jpeg" && stripMetadata) {
      const stripped = stripJpegMetadata(new Uint8Array(await original.arrayBuffer()));
      passthrough = stripped ? new Blob([stripped as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }) : original;
    } else {
      passthrough = original;
    }
    if (mode === "lossless") {
      return { blob: passthrough, mimeType, quality: null, ssim: 1, note: "Giữ nguyên điểm ảnh gốc, chỉ bỏ metadata" };
    }
  }

  let result: EncodeResult;
  if (mimeType === "image/png") {
    result = { blob: await canvasToBlob(canvas, mimeType), mimeType, quality: null, ssim: 1, note: "PNG lossless" };
  } else if (mimeType === "image/webp" && mode === "lossless") {
    // Chrome/Edge: quality = 1 → WebP lossless thật.
    result = { blob: await canvasToBlob(canvas, mimeType, 1), mimeType, quality: 1, ssim: 1, note: "WebP lossless" };
  } else {
    result = await searchQuality(canvas, mimeType, mode, input.maxQuality);
  }

  // Không bao giờ trả về file lớn hơn file gốc khi ảnh không đổi.
  if (passthrough && passthrough.size <= result.blob.size) {
    return { blob: passthrough, mimeType, quality: null, ssim: 1, note: "File gốc đã tối ưu hơn — giữ nguyên điểm ảnh gốc" };
  }
  return result;
}

/** Tìm nhị phân mức quality thấp nhất vẫn đạt ngưỡng SSIM của chế độ đã chọn. */
async function searchQuality(canvas: HTMLCanvasElement, mimeType: EncodeMime, mode: SmartCompressionMode, maxQuality: number): Promise<EncodeResult> {
  const target = SSIM_TARGETS[mode];
  let hi = Math.min(Math.max(maxQuality, MIN_QUALITY[mode]), 1);
  let lo = Math.min(MIN_QUALITY[mode], hi);
  const tiles = pickSampleTiles(canvas.width, canvas.height);
  const reference = readTiles(canvas, tiles);

  let best: { blob: Blob; quality: number; ssim: number } | null = null;
  const highBlob = await canvasToBlob(canvas, mimeType, hi);
  const highScore = await similarity(reference, tiles, highBlob);
  best = { blob: highBlob, quality: hi, ssim: highScore };
  if (highScore >= target) {
    for (let step = 0; step < 6 && hi - lo > 0.02; step += 1) {
      const mid = Math.round(((lo + hi) / 2) * 100) / 100;
      const blob = await canvasToBlob(canvas, mimeType, mid);
      const score = await similarity(reference, tiles, blob);
      if (score >= target) {
        hi = mid;
        if (blob.size < best.blob.size) best = { blob, quality: mid, ssim: score };
      } else {
        lo = mid;
      }
    }
  }
  return {
    blob: best.blob,
    mimeType,
    quality: best.quality,
    ssim: best.ssim,
    note: `Tự chọn quality ${best.quality.toFixed(2)} · độ giống gốc ${(best.ssim * 100).toFixed(1)}%`,
  };
}
