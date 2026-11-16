export type OutputFormat = "image/jpeg" | "image/png" | "image/webp";
export type ResizeMode = "none" | "fit" | "fill" | "width" | "height";
export type CompressionMode = "lossless" | "quality" | "maximum";

export type CropRect = { x: number; y: number; width: number; height: number };

export type ImageStudioOptions = {
  outputFormat: OutputFormat;
  quality: number;
  compressionMode: CompressionMode;
  resizeMode: ResizeMode;
  width: number;
  height: number;
  keepRatio: boolean;
  rotate: number;
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: boolean;
  stripMetadata: boolean;
  maxDimension: number;
  presetSize: string;
  referenceStyle: "standard" | "panorama-360" | "room-wide" | "portrait-v";
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkSize: number;
  /** Màu nền tô vào vùng trong suốt: "transparent" hoặc mã hex. JPEG không có alpha nên "transparent" → trắng. */
  backgroundColor?: string;
  /** Góc nhìn mỗi ống kính fisheye (độ) dùng khi ghép INSP dual-fisheye thành ảnh 360°. */
  fisheyeFov?: number;
  /** Mức làm nét (0–100) áp dụng sau khi ghép ảnh INSP. */
  fisheyeSharpen?: number;
};

export type ProcessedImage = {
  id: string;
  originalName: string;
  outputName: string;
  originalSize: number;
  outputSize: number;
  width: number;
  height: number;
  mimeType: OutputFormat;
  blob: Blob;
  url: string;
  sourcePreviewUrl: string;
  thumbnail?: { name: string; blob: Blob };
  /** Mô tả cách ảnh được nén (quality tự chọn, giữ file gốc…). */
  compressionNote?: string;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export * from "./fisheye";
import {
  DEFAULT_FISHEYE_FOV,
  DEFAULT_FISHEYE_SHARPEN,
  dualFisheyeToEquirect,
  looksLikeDualFisheye,
  readInspCalibration,
  renderEquirectToPerspective,
  sharpenImageData,
  type DualFisheyeCalibration,
  type RawImageData,
} from "./fisheye";
import type { StitchRequest, StitchResponse } from "./stitch.worker";
import { smartEncode } from "./compress";

export function isInspFile(file: File | string): boolean {
  const name = typeof file === "string" ? file : file.name;
  const lower = name.toLowerCase();
  return lower.endsWith(".insp");
}

export const IMAGE_PRESETS = ["1920x1080", "1600x900", "1200x630", "1080x1080", "1080x1350", "800x600", "600x400", "400x400"] as const;
export const ASPECT_PRESETS = {
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "2:3": { width: 1000, height: 1500 },
  "4:3": { width: 1200, height: 900 },
} as const;

export const REFERENCE_STYLE_PRESETS = {
  standard: { width: 1600, height: 900, label: "Chuẩn" },
  "panorama-360": { width: 2048, height: 1024, label: "Panorama 360°" },
  "room-wide": { width: 1800, height: 980, label: "Không gian rộng" },
  "portrait-v": { width: 1000, height: 1500, label: "Portrait" },
} as const;

export function resolvePresetSize(preset: string): { width: number; height: number } | null {
  const match = IMAGE_PRESETS.find((item) => item === preset);
  if (!match) return null;
  const [width, height] = match.split("x").map(Number);
  return { width, height };
}

export function resolveAspectPreset(preset: string): { width: number; height: number } | null {
  const match = ASPECT_PRESETS[preset as keyof typeof ASPECT_PRESETS];
  return match ?? null;
}

export function resolveReferenceStylePreset(preset: string): { width: number; height: number; label: string } | null {
  const match = REFERENCE_STYLE_PRESETS[preset as keyof typeof REFERENCE_STYLE_PRESETS];
  return match ?? null;
}

export function normalizeCropRect(rect: Partial<CropRect>, sourceWidth: number, sourceHeight: number): CropRect {
  const x = clamp(Math.round(rect.x ?? 0), 0, Math.max(0, sourceWidth - 1));
  const y = clamp(Math.round(rect.y ?? 0), 0, Math.max(0, sourceHeight - 1));
  const widthValue = Math.max(1, Math.round(rect.width ?? sourceWidth));
  const heightValue = Math.max(1, Math.round(rect.height ?? sourceHeight));
  const width = clamp(widthValue, 1, sourceWidth - x);
  const height = clamp(heightValue, 1, sourceHeight - y);

  return { x, y, width, height };
}

export function resolvePanoramaCrop(sourceWidth: number, sourceHeight: number, preset: ImageStudioOptions["referenceStyle"]): CropRect {
  if (preset === "standard") {
    return { x: 0, y: 0, width: sourceWidth, height: sourceHeight };
  }

  if (preset === "panorama-360") {
    return { x: 0, y: 0, width: sourceWidth, height: sourceHeight };
  }

  if (preset === "portrait-v") {
    const width = Math.max(400, Math.round(sourceWidth * 0.68));
    const height = Math.max(400, Math.round(sourceHeight * 0.84));
    return {
      x: Math.round((sourceWidth - width) / 2),
      y: Math.round((sourceHeight - height) / 2),
      width,
      height,
    };
  }

  const width = Math.min(sourceWidth, Math.max(600, Math.round(sourceWidth * 0.72)));
  const height = Math.min(sourceHeight, Math.max(320, Math.round(sourceHeight * 0.8)));
  const x = Math.max(0, Math.round((sourceWidth - width) / 2));
  const y = Math.max(0, Math.round(sourceHeight * 0.1));

  return { x, y, width, height };
}

export function projectEquirectangularToPerspective(
  size: { width: number; height: number },
  fovDeg: number,
  yawDeg: number = 0,
  pitchDeg: number = 0,
) {
  return {
    width: Math.max(1, size.width),
    height: Math.max(1, size.height),
    fov: clamp(fovDeg, 30, 160),
    yaw: yawDeg,
    pitch: pitchDeg,
  };
}


export type ProcessingSource = {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** true nếu ảnh đã được ghép từ dual-fisheye sang equirectangular */
  stitched: boolean;
};

/**
 * Nạp ảnh nguồn để xử lý. Với file INSP dạng dual-fisheye sẽ tự động ghép thành
 * ảnh panorama 360° equirectangular (2:1).
 */
function rawToCanvas(raw: RawImageData): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = raw.width;
  canvas.height = raw.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
  ctx.putImageData(new ImageData(raw.data as Uint8ClampedArray<ArrayBuffer>, raw.width, raw.height), 0, 0);
  return canvas;
}

export function canvasSourceToRaw(source: CanvasImageSource, width: number, height: number): RawImageData {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
  ctx.drawImage(source, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

let stitchWorker: Worker | null = null;
let stitchRequestId = 0;
const stitchPending = new Map<number, (response: StitchResponse) => void>();

function getStitchWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (!stitchWorker) {
    try {
      stitchWorker = new Worker(new URL("./stitch.worker.ts", import.meta.url), { type: "module" });
      stitchWorker.onmessage = (event: MessageEvent<StitchResponse>) => {
        stitchPending.get(event.data.id)?.(event.data);
        stitchPending.delete(event.data.id);
      };
      stitchWorker.onerror = () => {
        for (const [id, resolve] of stitchPending) resolve({ id, ok: false, message: "Không thể ghép ảnh 360° (worker lỗi)." });
        stitchPending.clear();
        stitchWorker?.terminate();
        stitchWorker = null;
      };
    } catch {
      return null;
    }
  }
  return stitchWorker;
}

/** Ghép trong Web Worker (trang không bị đứng); trình duyệt không hỗ trợ thì chạy ngay trên main thread. */
async function stitchOffMainThread(source: ImageData, calibration: DualFisheyeCalibration, outputWidth: number, sharpen: number): Promise<RawImageData> {
  const worker = getStitchWorker();
  if (!worker) return sharpenImageData(dualFisheyeToEquirect(source, calibration, outputWidth), sharpen);

  const id = (stitchRequestId += 1);
  const pixels = source.data.buffer as ArrayBuffer;
  const response = await new Promise<StitchResponse>((resolve) => {
    stitchPending.set(id, resolve);
    const request: StitchRequest = { id, pixels, width: source.width, height: source.height, calibration, outputWidth, sharpen };
    worker.postMessage(request, [pixels]);
  });
  if (!response.ok) throw new Error(response.message);
  return { data: new Uint8ClampedArray(response.pixels), width: response.width, height: response.height };
}

type SourceOptions = { fisheyeFov?: number; fisheyeSharpen?: number; maxOutputWidth?: number };

/** Chỉ giữ ảnh nguồn của vài file gần nhất: mỗi ảnh 360° đã ghép chiếm ~75 MB bộ nhớ. */
const MAX_CACHED_FILES = 2;
const processingSourceCache = new Map<File, Map<string, Promise<ProcessingSource>>>();

export function loadProcessingSource(
  file: File,
  options: SourceOptions = {},
): Promise<ProcessingSource> {
  const key = `${options.fisheyeFov ?? DEFAULT_FISHEYE_FOV}|${options.fisheyeSharpen ?? DEFAULT_FISHEYE_SHARPEN}|${options.maxOutputWidth ?? 0}`;
  let perFile = processingSourceCache.get(file);
  if (perFile) {
    processingSourceCache.delete(file); // đưa lên cuối (mới dùng nhất)
  } else {
    perFile = new Map();
  }
  processingSourceCache.set(file, perFile);
  while (processingSourceCache.size > MAX_CACHED_FILES) {
    processingSourceCache.delete(processingSourceCache.keys().next().value as File);
  }
  const cached = perFile.get(key);
  if (cached) return cached;
  const pending = buildProcessingSource(file, options);
  perFile.set(key, pending);
  pending.catch(() => perFile?.delete(key));
  return pending;
}

async function buildProcessingSource(
  file: File,
  options: SourceOptions,
): Promise<ProcessingSource> {
  const image = await loadImageFromFile(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;

  if (!isInspFile(file) || Math.abs(width / height - 2) > 0.1) {
    return { source: image, width, height, stitched: false };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
  ctx.drawImage(image, 0, 0);
  const sourceData = ctx.getImageData(0, 0, width, height);

  if (!looksLikeDualFisheye(sourceData)) {
    return { source: image, width, height, stitched: false };
  }

  const fov = options.fisheyeFov ?? DEFAULT_FISHEYE_FOV;
  const calibration = await readInspCalibration(file, width, height, fov);
  const outputWidth = Math.min(width, options.maxOutputWidth ?? width);
  const result = await stitchOffMainThread(sourceData, calibration, outputWidth, options.fisheyeSharpen ?? DEFAULT_FISHEYE_SHARPEN);
  const outCanvas = rawToCanvas(result);

  return { source: outCanvas, width: result.width, height: result.height, stitched: true };
}

export function buildOutputFileName(originalName: string, mimeType: OutputFormat) {
  const extMap: Record<OutputFormat, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const base = originalName.replace(/\.[a-z0-9]+$/i, "") || "image";
  return `${base}.${extMap[mimeType]}`;
}

function calcDimensions(sourceWidth: number, sourceHeight: number, options: ImageStudioOptions) {
  let targetWidth = sourceWidth;
  let targetHeight = sourceHeight;

  const preset = options.presetSize ? resolvePresetSize(options.presetSize) : null;
  if (preset && options.resizeMode === "none") {
    targetWidth = preset.width;
    targetHeight = preset.height;
  }

  const stylePreset = resolveReferenceStylePreset(options.referenceStyle);
  // Panorama 360° giữ nguyên độ phân giải gốc để không mất chi tiết.
  if (stylePreset && options.referenceStyle !== "standard" && options.referenceStyle !== "panorama-360") {
    targetWidth = stylePreset.width;
    targetHeight = stylePreset.height;
  }

  if (options.maxDimension > 0) {
    const scale = Math.min(options.maxDimension / Math.max(sourceWidth, sourceHeight), 1);
    targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    targetHeight = Math.max(1, Math.round(sourceHeight * scale));
  }

  if (options.resizeMode === "width" && options.width > 0) {
    targetWidth = options.width;
    if (options.keepRatio && options.height > 0) {
      targetHeight = Math.round((sourceHeight / sourceWidth) * targetWidth);
    }
  }

  if (options.resizeMode === "height" && options.height > 0) {
    targetHeight = options.height;
    if (options.keepRatio && options.width > 0) {
      targetWidth = Math.round((sourceWidth / sourceHeight) * targetHeight);
    }
  }

  if ((options.resizeMode === "fit" || options.resizeMode === "fill") && options.width > 0 && options.height > 0) {
    const ratioX = options.width / sourceWidth;
    const ratioY = options.height / sourceHeight;
    const scale = options.resizeMode === "fit" ? Math.min(ratioX, ratioY) : Math.max(ratioX, ratioY);
    targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    targetHeight = Math.max(1, Math.round(sourceHeight * scale));
  }

  if (options.keepRatio && options.width > 0 && options.height > 0 && (options.resizeMode === "fit" || options.resizeMode === "fill")) {
    const ratio = Math.min(options.width / targetWidth, options.height / targetHeight);
    targetWidth = Math.max(1, Math.round(targetWidth * ratio));
    targetHeight = Math.max(1, Math.round(targetHeight * ratio));
  }

  if (options.resizeMode !== "none" && options.width > 0 && options.height > 0 && !options.keepRatio) {
    targetWidth = options.width;
    targetHeight = options.height;
  }

  return {
    width: Math.max(1, targetWidth),
    height: Math.max(1, targetHeight),
  };
}

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`Không thể đọc dữ liệu hình ảnh: ${file.name}`));
      element.src = objectUrl;
    });
    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function applyWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  options: ImageStudioOptions,
) {
  const text = options.watermarkText.trim();
  if (!text) return;

  const opacity = clamp(options.watermarkOpacity, 0.05, 0.95);
  const size = clamp(options.watermarkSize || 28, 12, 140);
  ctx.save();
  ctx.font = `700 ${size}px sans-serif`;
  ctx.fillStyle = `rgba(255,255,255,${opacity})`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(text, canvasWidth - 20, canvasHeight - 20);
  ctx.restore();
}

function applyImageAdjustments(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  canvasWidth: number,
  canvasHeight: number,
  options: ImageStudioOptions,
  crop: CropRect,
) {
  const brightness = clamp(options.brightness, -100, 100);
  const contrast = clamp(options.contrast, -100, 100);
  const saturation = clamp(options.saturation, -100, 100);
  const rotateRadians = (options.rotate % 360) * (Math.PI / 180);

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (options.outputFormat === "image/jpeg" || resolveBackgroundColor(options)) {
    // JPEG không có kênh alpha: nền trong suốt sẽ thành đen nếu không tô màu.
    ctx.fillStyle = resolveBackgroundColor(options) ?? "#ffffff";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
  ctx.save();

  if (rotateRadians !== 0) {
    ctx.translate(canvasWidth / 2, canvasHeight / 2);
    ctx.rotate(rotateRadians);
    ctx.translate(-canvasWidth / 2, -canvasHeight / 2);
  }

  ctx.filter = `brightness(${100 + brightness}%) contrast(${100 + contrast}%) saturate(${100 + saturation}%) ${options.grayscale ? "grayscale(100%)" : "grayscale(0%)"}`;
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvasWidth, canvasHeight);
  ctx.restore();
  applyWatermark(ctx, canvasWidth, canvasHeight, options);
}

/** Màu nền hợp lệ cần tô, hoặc null nếu giữ trong suốt. */
export function resolveBackgroundColor(options: Pick<ImageStudioOptions, "backgroundColor">): string | null {
  const color = options.backgroundColor?.trim();
  if (!color || color === "transparent") return null;
  return /^#[0-9a-f]{6}$/i.test(color) ? color : null;
}

/** Ảnh equirectangular 360° (tỷ lệ ~2:1) — chỉ loại này mới chiếu phối cảnh được. */
function isEquirect(width: number, height: number) {
  return Math.abs(width / height - 2) < 0.05;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: OutputFormat, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Không thể tạo ảnh đầu ra từ canvas."))),
      mimeType,
      mimeType === "image/png" ? undefined : quality,
    );
  });
}

/** Tên file khi xử lý hàng loạt: `<mã phòng>-01.jpg`, `<mã phòng>-02.jpg`… */
export function buildBatchFileName(prefix: string, index: number, total: number, mimeType: OutputFormat) {
  const safe = prefix.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-");
  const digits = Math.max(2, String(total).length);
  return buildOutputFileName(`${safe}-${String(index + 1).padStart(digits, "0")}`, mimeType);
}

export type BatchOptions = {
  /** Tiền tố tên file (vd. mã phòng). Rỗng = giữ tên gốc. */
  namePrefix?: string;
  /** Chiều rộng thumbnail (px). 0 = không tạo. */
  thumbnailWidth?: number;
  onProgress?: (done: number, total: number, currentName: string) => void;
};

export async function processImageFile(file: File, options: ImageStudioOptions, extra: { outputName?: string; thumbnailWidth?: number } = {}): Promise<ProcessedImage> {
  const { source: image, width: sourceWidth, height: sourceHeight, stitched } = await loadProcessingSource(file, { fisheyeFov: options.fisheyeFov, fisheyeSharpen: options.fisheyeSharpen });
  const isPanoramaInput = isInspFile(file) || sourceWidth > sourceHeight * 1.5;
  const referenceCrop = isPanoramaInput && options.referenceStyle !== "standard" ? resolvePanoramaCrop(sourceWidth, sourceHeight, options.referenceStyle) : null;

  const crop = normalizeCropRect(
    referenceCrop ?? {
      x: options.cropX,
      y: options.cropY,
      width: options.cropWidth > 0 ? options.cropWidth : sourceWidth,
      height: options.cropHeight > 0 ? options.cropHeight : sourceHeight,
    },
    sourceWidth,
    sourceHeight,
  );

  // Nguồn cho bước chỉnh màu/resize cuối cùng, và vùng cần lấy từ nguồn đó.
  let effectSource: CanvasImageSource = image;
  let effectCrop: CropRect = crop;

  if (options.referenceStyle === "room-wide" && isEquirect(sourceWidth, sourceHeight)) {
    // Ảnh 360° → ảnh phẳng góc rộng nhìn thẳng về phía trước (như chụp bằng ống góc rộng).
    const flat = renderEquirectToPerspective(canvasSourceToRaw(image, sourceWidth, sourceHeight), {
      width: crop.width,
      height: crop.height,
      fovDeg: 100,
      yawDeg: 0,
      pitchDeg: 0,
    });
    effectSource = rawToCanvas(flat);
    effectCrop = { x: 0, y: 0, width: flat.width, height: flat.height };
  }

  const { width, height } = calcDimensions(effectCrop.width, effectCrop.height, options);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  applyImageAdjustments(ctx, effectSource, width, height, options, effectCrop);

  const untouched =
    !stitched &&
    effectSource === image &&
    crop.x === 0 &&
    crop.y === 0 &&
    crop.width === sourceWidth &&
    crop.height === sourceHeight &&
    width === sourceWidth &&
    height === sourceHeight &&
    options.rotate % 360 === 0 &&
    options.brightness === 0 &&
    options.contrast === 0 &&
    options.saturation === 0 &&
    !options.grayscale &&
    !options.watermarkText.trim() &&
    // Tô nền cho PNG/WebP làm thay đổi ảnh có vùng trong suốt.
    (options.outputFormat === "image/jpeg" || !resolveBackgroundColor(options));

  const encoded = await smartEncode({
    canvas,
    mimeType: options.outputFormat,
    mode: options.compressionMode,
    maxQuality: options.quality,
    original: file,
    untouched,
    stripMetadata: options.stripMetadata,
  });
  const { blob, mimeType } = encoded;
  const outputName = extra.outputName ?? buildOutputFileName(file.name, mimeType);

  let thumbnail: ProcessedImage["thumbnail"];
  if (extra.thumbnailWidth && extra.thumbnailWidth > 0) {
    const thumbW = Math.min(extra.thumbnailWidth, width);
    const thumbH = Math.max(1, Math.round((height / width) * thumbW));
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext("2d");
    if (!thumbCtx) throw new Error("Trình duyệt không hỗ trợ xử lý canvas cần thiết.");
    thumbCtx.fillStyle = resolveBackgroundColor(options) ?? "#ffffff";
    thumbCtx.fillRect(0, 0, thumbW, thumbH);
    thumbCtx.imageSmoothingQuality = "high";
    thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
    thumbnail = { name: outputName, blob: await canvasToBlob(thumbCanvas, "image/jpeg", 0.85) };
  }

  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    originalName: file.name,
    outputName,
    originalSize: file.size,
    outputSize: blob.size,
    width,
    height,
    mimeType,
    blob,
    url: URL.createObjectURL(blob),
    sourcePreviewUrl: URL.createObjectURL(file),
    thumbnail,
    compressionNote: encoded.note,
  };
}

/** Xử lý tuần tự (không song song) để không giữ nhiều ảnh lớn trong bộ nhớ cùng lúc. */
export async function processImages(files: File[], options: ImageStudioOptions, batch: BatchOptions = {}) {
  const results: ProcessedImage[] = [];
  const prefix = batch.namePrefix?.trim() ?? "";
  for (const [index, file] of files.entries()) {
    batch.onProgress?.(index, files.length, file.name);
    results.push(
      await processImageFile(file, options, {
        outputName: prefix ? buildBatchFileName(prefix, index, files.length, options.outputFormat) : undefined,
        thumbnailWidth: batch.thumbnailWidth,
      }),
    );
  }
  batch.onProgress?.(files.length, files.length, "");
  return results;
}

export async function createZipFromImages(images: ProcessedImage[]) {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const used = new Set<string>();

  for (const image of images) {
    let name = image.outputName;
    for (let n = 2; used.has(name); n += 1) name = image.outputName.replace(/(\.[a-z0-9]+)$/i, `-${n}$1`);
    used.add(name);
    zip.file(name, image.blob);
    if (image.thumbnail) zip.file(`thumbs/${name.replace(/\.[a-z0-9]+$/i, ".jpg")}`, image.thumbnail.blob);
  }

  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}
