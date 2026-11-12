/**
 * Chuyển PDF sang Word — chuyển PDF thành DOCX chỉnh sửa được, giữ nguyên bố cục:
 * khổ giấy, lề, font, cỡ chữ, đậm/nghiêng/gạch chân, màu, canh lề, khoảng cách dòng, bảng, hình.
 * Toàn bộ xử lý chạy trên trình duyệt; file không được gửi lên server.
 */
import JSZip from "jszip";
import { writeDocx } from "./docx-writer";
import { createTextMeasurer, extractPdf, type OcrMode, type ProgressHandler } from "./extract";
import { documentMargins, layoutPage } from "./layout";
import { closePdf, openPdf } from "./pdfjs";

export type ConversionMode = "layout" | "layout-ocr";

export type ConversionOptions = {
  mode: ConversionMode;
  /** Giữ đúng chỗ xuống dòng như PDF (ít bị lệch dòng hơn, nhưng sửa chữ sẽ không tự dàn lại dòng) */
  keepLineBreaks?: boolean;
  /** false: không bao giờ OCR (Super Admin tắt ở cài đặt tool); trang scan giữ nguyên dạng ảnh */
  ocrEnabled?: boolean;
  onProgress?: ProgressHandler;
};

export type PdfClassification = "Text-based PDF" | "Image-based PDF" | "Mixed PDF" | "Unsupported / Protected PDF";

export type PdfAnalysis = {
  fileName: string;
  size: number;
  pageCount: number;
  classification: PdfClassification;
  hasTextLayer: boolean;
  /** Số trang không có lớp chữ (trang scan) */
  scannedPages: number;
  isProtected: boolean;
  warnings: string[];
};

export function formatBytes(value: number) {
  if (value <= 0) return "0 KB";
  const units = ["B", "KB", "MB", "GB"];
  const exp = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const scaled = value / 1024 ** exp;
  return `${scaled.toFixed(scaled >= 10 || exp === 0 ? 0 : 1)} ${units[exp]}`;
}

export function isPdfFile(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** Phân loại PDF: có lớp chữ (chuyển trực tiếp) hay là bản scan (cần OCR). */
export async function analyzePdfFile(file: File): Promise<PdfAnalysis> {
  const base = { fileName: file.name, size: file.size };
  try {
    const pdf = await openPdf(file);
    let textPages = 0;
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      if (content.items.some((item) => "str" in item && item.str.trim().length > 0)) textPages += 1;
      page.cleanup();
    }
    const pageCount = pdf.numPages;
    await closePdf(pdf);

    const scannedPages = pageCount - textPages;
    const classification: PdfClassification = textPages === 0 ? "Image-based PDF" : scannedPages > 0 ? "Mixed PDF" : "Text-based PDF";
    const warnings: string[] = [];
    if (textPages === 0) warnings.push("PDF dạng ảnh scan: chữ sẽ được nhận dạng bằng OCR (tiếng Việt + tiếng Anh), độ chính xác phụ thuộc chất lượng bản scan.");
    else if (scannedPages > 0) warnings.push(`${scannedPages} trang không có lớp chữ sẽ được OCR.`);
    return { ...base, pageCount, classification, hasTextLayer: textPages > 0, scannedPages, isProtected: false, warnings };
  } catch (error) {
    const message = error instanceof Error ? `${error.name} ${error.message}`.toLowerCase() : "";
    const isProtected = /password/.test(message);
    return {
      ...base,
      pageCount: 0,
      classification: "Unsupported / Protected PDF",
      hasTextLayer: false,
      scannedPages: 0,
      isProtected,
      warnings: [isProtected ? "PDF được bảo vệ bằng mật khẩu. Hãy gỡ mật khẩu trước khi chuyển đổi." : "Tệp không đọc được hoặc không phải PDF hợp lệ."],
    };
  }
}

/** Ảnh xem trước một trang (data URL). */
export async function renderPdfPage(file: File, pageNumber: number, scale = 1.3): Promise<{ url: string; pageCount: number }> {
  const pdf = await openPdf(file);
  try {
    const page = await pdf.getPage(Math.max(1, Math.min(pageNumber, pdf.numPages)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không thể tạo canvas preview cho PDF.");
    await page.render({ canvas: null, canvasContext: ctx, viewport }).promise;
    return { url: canvas.toDataURL("image/png"), pageCount: pdf.numPages };
  } finally {
    await closePdf(pdf);
  }
}

export async function convertPdfToDocx(file: File, options: ConversionOptions): Promise<Blob> {
  if (!isPdfFile(file)) throw new Error("Chỉ chấp nhận file PDF hợp lệ.");

  const ocr: OcrMode = options.ocrEnabled === false ? "never" : options.mode === "layout-ocr" ? "always" : "auto";
  let pages;
  try {
    pages = await extractPdf(file, { ocr, onProgress: options.onProgress });
  } catch (error) {
    const message = error instanceof Error ? `${error.name} ${error.message}` : "";
    if (/password/i.test(message)) throw new Error("PDF được bảo vệ bằng mật khẩu. Hãy gỡ mật khẩu trước khi chuyển đổi.");
    throw error;
  }

  const measure = createTextMeasurer();
  const margins = documentMargins(pages);
  const models = pages.map((page) => layoutPage(page, { measure, keepLineBreaks: options.keepLineBreaks, documentMargins: margins }));
  return writeDocx(models, { title: file.name.replace(/\.pdf$/i, "") });
}

export async function convertMultiplePdfs(files: File[], options: ConversionOptions & { nameOf: (file: File) => string; onFile?: (index: number, total: number, name: string) => void }): Promise<Blob> {
  const zip = new JSZip();
  const used = new Set<string>();
  for (const [index, file] of files.entries()) {
    options.onFile?.(index, files.length, file.name);
    const blob = await convertPdfToDocx(file, options);
    let name = options.nameOf(file);
    for (let n = 2; used.has(name); n += 1) name = options.nameOf(file).replace(/\.docx$/i, `-${n}.docx`);
    used.add(name);
    zip.file(name, blob);
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
