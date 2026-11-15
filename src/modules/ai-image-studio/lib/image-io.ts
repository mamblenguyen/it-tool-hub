// Đọc / ghi ảnh trên trình duyệt: kiểm tra loại file THẬT (magic bytes, không tin đuôi file), giới hạn kích thước,
// chuyển giữa File ↔ RGBA ↔ Blob, ghép nền, làm nét, thumbnail. Không gửi ảnh đi đâu.

export type Rgba = { data: Uint8ClampedArray; width: number; height: number };
export type ExportFormat = "png" | "jpeg" | "webp";
export const EXPORT_FORMATS: readonly { value: ExportFormat; label: string; mime: string; ext: string }[] = [
  { value: "png", label: "PNG (giữ nền trong suốt)", mime: "image/png", ext: "png" },
  { value: "jpeg", label: "JPEG (nhẹ, không trong suốt)", mime: "image/jpeg", ext: "jpg" },
  { value: "webp", label: "WebP (nhẹ, giữ trong suốt)", mime: "image/webp", ext: "webp" },
];

/** Nhận diện định dạng từ vài byte đầu. Không nhận SVG (có thể chứa script) hay định dạng lạ. */
export function sniffImageType(head: Uint8Array): "png" | "jpeg" | "webp" | "gif" | "bmp" | null {
  const b = head;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "gif";
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) return "bmp";
  return null;
}

export type ImageLimits = { maxBytes: number; maxMegapixels: number };

export class ImageInputError extends Error {}

/** Đọc file người dùng chọn → bitmap đã kiểm tra. Ném ImageInputError với thông báo tiếng Việt. */
export async function readImageFile(file: Blob, limits: ImageLimits): Promise<ImageBitmap> {
  if (file.size === 0) throw new ImageInputError("File rỗng.");
  if (file.size > limits.maxBytes) throw new ImageInputError(`Ảnh quá lớn (${(file.size / 1048576).toFixed(1)} MB), tối đa ${Math.round(limits.maxBytes / 1048576)} MB.`);
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!sniffImageType(head)) throw new ImageInputError("Không phải ảnh hợp lệ. Chỉ nhận PNG, JPEG, WebP, GIF, BMP.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageInputError("Không đọc được ảnh (file hỏng hoặc định dạng không hỗ trợ).");
  }
  const mp = (bitmap.width * bitmap.height) / 1e6;
  if (mp > limits.maxMegapixels) {
    bitmap.close();
    throw new ImageInputError(`Ảnh ${bitmap.width}×${bitmap.height} (${mp.toFixed(1)} MP) vượt giới hạn ${limits.maxMegapixels} MP.`);
  }
  return bitmap;
}

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ canvas 2D");
  return { c, ctx };
}

/** Vẽ ảnh (giữ tỉ lệ) vào khung width×height. fit "cover": cắt giữa cho đầy khung · "contain": giữ trọn ảnh. */
export function toRgba(source: CanvasImageSource & { width: number; height: number }, width = source.width, height = source.height, fit: "cover" | "stretch" = "stretch"): Rgba {
  const { ctx } = canvas(width, height);
  ctx.imageSmoothingQuality = "high";
  if (fit === "cover") {
    const k = Math.max(width / source.width, height / source.height);
    const w = source.width * k;
    const h = source.height * k;
    ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  } else {
    ctx.drawImage(source, 0, 0, width, height);
  }
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}

export function rgbaCanvas(img: Rgba) {
  const { c, ctx } = canvas(img.width, img.height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c;
}

export function rgbaToBlob(img: Rgba, format: ExportFormat = "png", quality = 0.92): Promise<Blob> {
  const c = rgbaCanvas(img);
  if (format === "jpeg") {
    // JPEG không có kênh trong suốt: lót nền trắng thay vì để đen
    const { c: flat, ctx } = canvas(img.width, img.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, img.width, img.height);
    ctx.drawImage(c, 0, 0);
    return blobOf(flat, "image/jpeg", quality);
  }
  return blobOf(c, format === "webp" ? "image/webp" : "image/png", quality);
}

function blobOf(c: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Không xuất được ảnh"))), mime, quality));
}

/** Chuyển một Blob ảnh đã lưu sang định dạng khác để tải về. */
export async function convertBlob(blob: Blob, format: ExportFormat): Promise<Blob> {
  const target = EXPORT_FORMATS.find((f) => f.value === format)!;
  if (blob.type === target.mime) return blob;
  const bitmap = await createImageBitmap(blob);
  const rgba = toRgba(bitmap);
  bitmap.close();
  return rgbaToBlob(rgba, format, 0.95);
}

/** Thumbnail WebP cạnh dài ≤ size (thư viện ảnh). */
export async function thumbnailOf(blob: Blob, size = 320): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const k = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const rgba = toRgba(bitmap, Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)));
  bitmap.close();
  return rgbaToBlob(rgba, "webp", 0.82);
}

export function resizeRgba(img: Rgba, width: number, height: number): Rgba {
  return toRgba(rgbaCanvas(img), width, height);
}

/** Kênh alpha (0..255) của ảnh RGBA. */
export function alphaOf(img: Rgba): Uint8ClampedArray {
  const out = new Uint8ClampedArray(img.width * img.height);
  for (let i = 0; i < out.length; i++) out[i] = img.data[i * 4 + 3];
  return out;
}

/** Làm mềm biên mask (box blur 2 lượt, bán kính r px) — dùng để chuyển tiếp mượt giữa vùng sửa và vùng giữ nguyên. */
export function featherMask(mask: Uint8ClampedArray, width: number, height: number, r: number): Uint8ClampedArray {
  if (r <= 0) return mask;
  let src = Float32Array.from(mask);
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(src.length);
    for (let y = 0; y < height; y++) {
      let acc = 0;
      const row = y * width;
      for (let x = -r; x < width; x++) {
        const add = x + r < width ? src[row + x + r] : 0;
        const sub = x - r - 1 >= 0 ? src[row + x - r - 1] : 0;
        acc += add - sub;
        if (x >= 0) tmp[row + x] = acc / (Math.min(width - 1, x + r) - Math.max(0, x - r) + 1);
      }
    }
    const out = new Float32Array(src.length);
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let y = -r; y < height; y++) {
        const add = y + r < height ? tmp[(y + r) * width + x] : 0;
        const sub = y - r - 1 >= 0 ? tmp[(y - r - 1) * width + x] : 0;
        acc += add - sub;
        if (y >= 0) out[y * width + x] = acc / (Math.min(height - 1, y + r) - Math.max(0, y - r) + 1);
      }
    }
    src = out;
  }
  return Uint8ClampedArray.from(src);
}

/** Trộn hai ảnh cùng kích thước theo mask (255 = lấy `top`, 0 = giữ `base`). */
export function blendByMask(base: Rgba, top: Rgba, mask: Uint8ClampedArray): Rgba {
  const out = new Uint8ClampedArray(base.data.length);
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i] / 255;
    for (let c = 0; c < 4; c++) out[i * 4 + c] = top.data[i * 4 + c] * a + base.data[i * 4 + c] * (1 - a);
  }
  return { data: out, width: base.width, height: base.height };
}

export type BackgroundFill = { kind: "transparent" } | { kind: "color"; color: string } | { kind: "image"; image: ImageBitmap };

/** Ghép chủ thể (RGB của ảnh gốc + alpha từ mô hình) lên nền mới. `soften` px làm mềm viền. */
export function composeSubject(original: Rgba, alpha: Uint8ClampedArray, fill: BackgroundFill, soften = 0): Rgba {
  const a = featherMask(alpha, original.width, original.height, soften);
  const { ctx } = canvas(original.width, original.height);
  if (fill.kind === "color") {
    ctx.fillStyle = fill.color;
    ctx.fillRect(0, 0, original.width, original.height);
  } else if (fill.kind === "image") {
    const k = Math.max(original.width / fill.image.width, original.height / fill.image.height);
    const w = fill.image.width * k;
    const h = fill.image.height * k;
    ctx.drawImage(fill.image, (original.width - w) / 2, (original.height - h) / 2, w, h);
  }
  const subject = new Uint8ClampedArray(original.data);
  for (let i = 0; i < a.length; i++) subject[i * 4 + 3] = Math.round((original.data[i * 4 + 3] * a[i]) / 255);
  const layer = rgbaCanvas({ data: subject, width: original.width, height: original.height });
  ctx.drawImage(layer, 0, 0);
  return { data: ctx.getImageData(0, 0, original.width, original.height).data, width: original.width, height: original.height };
}

/** Làm nét (unsharp mask): out = ảnh + amount·(ảnh − ảnh mờ). amount 0..2. */
export function unsharp(img: Rgba, amount: number, radius = 1): Rgba {
  if (amount <= 0) return img;
  const { width, height } = img;
  const out = new Uint8ClampedArray(img.data);
  const blurred = new Uint8ClampedArray(img.data.length);
  for (let c = 0; c < 3; c++) {
    const channel = new Uint8ClampedArray(width * height);
    for (let i = 0; i < channel.length; i++) channel[i] = img.data[i * 4 + c];
    const b = featherMask(channel, width, height, radius);
    for (let i = 0; i < b.length; i++) blurred[i * 4 + c] = b[i];
  }
  for (let i = 0; i < out.length; i++) {
    if (i % 4 === 3) continue;
    out[i] = img.data[i] + amount * (img.data[i] - blurred[i]);
  }
  return { data: out, width, height };
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Tên file an toàn (không dấu, không ký tự lạ). */
export function safeFileName(base: string, ext: string) {
  const clean = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .toLowerCase();
  return `${clean || "ai-image"}.${ext}`;
}
