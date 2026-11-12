/**
 * Đọc từng trang PDF trên trình duyệt thành PageInput:
 * - chữ (vị trí, font, cỡ, đậm/nghiêng, màu) từ lớp text của pdf.js, hoặc OCR nếu là trang scan;
 * - đường kẻ bảng, gạch chân, hình/logo/con dấu từ ảnh trang render KHÔNG có chữ.
 */
import { resolveFont } from "./fonts";
import type { Graphic, MeasureText, PageInput, Segment, TextSpan } from "./model";
import { closePdf, loadPdfjs, openPdf, type PdfPage } from "./pdfjs";
import { detectSegments, estimateBackground, findGraphicRegions, sampleFill, sampleTextColor, toHex, type Rect, type Rgba } from "./raster";
import { applyUnderlines, detectTables, keepTextTables } from "./tables";

export type OcrMode = "auto" | "always" | "never";
export type ProgressHandler = (info: { page: number; total: number; stage: string }) => void;

/** Độ phân giải render tối đa (cạnh dài, px) — đủ nét để dò đường kẻ 0.5pt mà không tốn bộ nhớ. */
const MAX_RENDER_SIZE = 3000;

type Canvas2D = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

function createCanvas(width: number, height: number): Canvas2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ canvas.");
  return { canvas, ctx };
}

function releaseCanvas({ canvas }: Canvas2D) {
  canvas.width = 0;
  canvas.height = 0;
}

const readPixels = ({ canvas, ctx }: Canvas2D): Rgba => ctx.getImageData(0, 0, canvas.width, canvas.height);

/**
 * Render trang; `withoutText` chặn lệnh vẽ chữ (fillText/strokeText) để chỉ còn hình, đường kẻ, nền.
 * Chữ xoay (không nằm ngang) vẫn được vẽ — nó sẽ đi theo hình vì Word khó tái tạo đúng.
 */
async function renderPage(page: PdfPage, scale: number, withoutText: boolean): Promise<Canvas2D> {
  const viewport = page.getViewport({ scale });
  const target = createCanvas(viewport.width, viewport.height);
  if (withoutText) {
    const { ctx } = target;
    const fillText = ctx.fillText.bind(ctx);
    const strokeText = ctx.strokeText.bind(ctx);
    const rotated = () => {
      const m = ctx.getTransform();
      return Math.abs(m.b) > 0.01 * Math.abs(m.a) || Math.abs(m.c) > 0.01 * Math.abs(m.d) || m.a < 0;
    };
    ctx.fillText = (...args: Parameters<CanvasRenderingContext2D["fillText"]>) => {
      if (rotated()) fillText(...args);
    };
    ctx.strokeText = (...args: Parameters<CanvasRenderingContext2D["strokeText"]>) => {
      if (rotated()) strokeText(...args);
    };
  }
  await page.render({ canvas: null, canvasContext: target.ctx, viewport }).promise;
  return target;
}

async function cropToPng(source: Canvas2D, rect: Rect, scale: number, bg: [number, number, number], transparentBackground: boolean): Promise<Graphic | null> {
  const x0 = Math.max(0, Math.floor(rect.x * scale) - 1);
  const y0 = Math.max(0, Math.floor(rect.y * scale) - 1);
  const x1 = Math.min(source.canvas.width, Math.ceil((rect.x + rect.width) * scale) + 1);
  const y1 = Math.min(source.canvas.height, Math.ceil((rect.y + rect.height) * scale) + 1);
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;

  const crop = createCanvas(x1 - x0, y1 - y0);
  const image = source.ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  if (transparentBackground) {
    // Nền trong suốt để hình không che chữ hay hình khác nằm chồng lên.
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const diff = Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
      if (diff < 10) d[i + 3] = 0;
      else if (diff < 28) d[i + 3] = Math.round(((diff - 10) / 18) * 255);
    }
  }
  crop.ctx.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => crop.canvas.toBlob(resolve, "image/png"));
  releaseCanvas(crop);
  if (!blob) return null;
  return { x: x0 / scale, y: y0 / scale, width: (x1 - x0) / scale, height: (y1 - y0) / scale, png: new Uint8Array(await blob.arrayBuffer()) };
}

async function solidPng(color: string): Promise<Uint8Array> {
  const canvas = createCanvas(4, 4);
  canvas.ctx.fillStyle = `#${color}`;
  canvas.ctx.fillRect(0, 0, 4, 4);
  const blob = await new Promise<Blob | null>((resolve) => canvas.canvas.toBlob(resolve, "image/png"));
  releaseCanvas(canvas);
  return new Uint8Array(await blob!.arrayBuffer());
}

/* ------------------------------ Lớp chữ PDF ------------------------------ */

type FontInfo = { name?: string; bold?: boolean; italic?: boolean; black?: boolean; isSerifFont?: boolean; isMonospace?: boolean };

async function readTextSpans(page: PdfPage, full: Rgba, graphics: Rgba, scale: number): Promise<TextSpan[]> {
  const { Util } = await loadPdfjs();
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const fonts = new Map<string, FontInfo>();
  const fontOf = (name: string): FontInfo => {
    if (!fonts.has(name)) {
      let info: FontInfo = {};
      try {
        info = page.commonObjs.has(name) ? (page.commonObjs.get(name) as FontInfo) : {};
      } catch {
        info = {};
      }
      fonts.set(name, info);
    }
    return fonts.get(name)!;
  };

  const spans: TextSpan[] = [];
  for (const raw of content.items) {
    if (!("str" in raw) || !raw.str || !raw.str.trim()) continue;
    const m = Util.transform(viewport.transform, raw.transform) as number[];
    const horizontal = Math.abs(m[1]) < 0.05 * Math.abs(m[0]) && Math.abs(m[2]) < 0.05 * Math.abs(m[3]) && m[0] > 0;
    if (!horizontal) continue; // chữ xoay: đã nằm trong hình
    const size = Math.abs(m[3]);
    if (size < 1) continue;
    const width = raw.width > 0 ? raw.width : size * 0.5 * raw.str.length;
    const info = fontOf(raw.fontName);
    const style = content.styles[raw.fontName];
    const font = resolveFont(info.name ?? style?.fontFamily, {
      bold: info.bold,
      italic: info.italic,
      black: info.black,
      serif: info.isSerifFont ?? (style?.fontFamily === "serif" ? true : style?.fontFamily === "sans-serif" ? false : undefined),
      monospace: info.isMonospace ?? style?.fontFamily === "monospace",
    });
    const x = m[4];
    const baseline = m[5];
    spans.push({
      text: raw.str,
      x,
      baseline,
      width,
      size,
      font,
      color: sampleTextColor(full, graphics, { x, y: baseline - size * 0.8, width, height: size }, scale),
    });
  }
  return spans;
}

/* ---------------------------------- OCR ---------------------------------- */

type OcrWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;

async function ocrSpans(worker: OcrWorker, full: Canvas2D, scale: number): Promise<TextSpan[]> {
  const { data } = await worker.recognize(full.canvas, {}, { blocks: true });
  const spans: TextSpan[] = [];
  for (const block of data.blocks ?? []) {
    for (const para of block.paragraphs) {
      for (const line of para.lines) {
        const { x0, y0, x1, y1 } = line.baseline;
        const baselineAt = (x: number) => (x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
        for (const word of line.words) {
          const text = word.text.trim();
          if (!text || word.confidence < 30) continue;
          const baselinePx = baselineAt((word.bbox.x0 + word.bbox.x1) / 2);
          const ascent = Math.max(1, baselinePx - line.bbox.y0);
          const size = Math.min(72, Math.max(4, ascent / scale / 0.72));
          spans.push({
            text,
            x: word.bbox.x0 / scale,
            baseline: baselinePx / scale,
            width: (word.bbox.x1 - word.bbox.x0) / scale,
            size: Math.round(size * 2) / 2,
            font: resolveFont(word.font_name || "Times New Roman"),
            color: "000000",
          });
        }
      }
    }
  }
  return spans;
}

/** Xoá chữ khỏi ảnh scan (tô bằng màu nền) để phần còn lại là hình/đường kẻ. */
function eraseWords(target: Canvas2D, spans: TextSpan[], scale: number, bg: [number, number, number]) {
  target.ctx.fillStyle = `#${toHex(bg)}`;
  for (const span of spans) {
    target.ctx.fillRect((span.x - 0.5) * scale, (span.baseline - span.size * 0.95) * scale, (span.width + 1) * scale, span.size * 1.25 * scale);
  }
}

/* --------------------------------- Trang --------------------------------- */

async function extractPage(page: PdfPage, ocr: OcrMode, getOcr: () => Promise<OcrWorker>, onStage: (stage: string) => void): Promise<PageInput> {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(2, MAX_RENDER_SIZE / Math.max(base.width, base.height));

  onStage("Đang render trang");
  const full = await renderPage(page, scale, false);
  let graphicsCanvas = await renderPage(page, scale, true);
  const fullPixels = readPixels(full);
  let graphicsPixels = readPixels(graphicsCanvas);
  const bg = estimateBackground(graphicsPixels);

  onStage("Đang đọc chữ");
  let spans = ocr === "always" ? [] : await readTextSpans(page, fullPixels, graphicsPixels, scale);
  const needsOcr = ocr === "always" || (ocr === "auto" && spans.length === 0);
  if (needsOcr) {
    onStage("Đang nhận dạng chữ (OCR)");
    spans = await ocrSpans(await getOcr(), full, scale);
    // Ảnh scan: chữ nằm trong ảnh nên phải tự xoá chữ để lấy phần hình.
    releaseCanvas(graphicsCanvas);
    graphicsCanvas = createCanvas(full.canvas.width, full.canvas.height);
    graphicsCanvas.ctx.drawImage(full.canvas, 0, 0);
    eraseWords(graphicsCanvas, spans, scale, bg);
    graphicsPixels = readPixels(graphicsCanvas);
    for (const span of spans) span.color = sampleTextColor(fullPixels, graphicsPixels, { x: span.x, y: span.baseline - span.size * 0.8, width: span.width, height: span.size }, scale);
  }

  onStage("Đang dò bảng và hình");
  const segments: Segment[] = detectSegments(graphicsPixels, scale, bg);
  const tables = keepTextTables(detectTables(segments, { width: base.width, height: base.height }), spans);
  const erase: Rect[] = [];
  const segmentRect = (s: Segment): Rect =>
    s.orientation === "h"
      ? { x: s.x1, y: s.y1 - s.thickness / 2, width: s.x2 - s.x1, height: s.thickness }
      : { x: s.x1 - s.thickness / 2, y: s.y1, width: s.thickness, height: s.y2 - s.y1 };

  const tableSegments = new Set(tables.flatMap((table) => table.segmentIds));
  for (const id of tableSegments) erase.push(segmentRect(segments[id]));
  for (const table of tables) {
    for (const cell of table.cells) {
      const rect = { x: table.xs[cell.col], y: table.ys[cell.row], width: table.xs[cell.col + cell.colSpan] - table.xs[cell.col], height: table.ys[cell.row + cell.rowSpan] - table.ys[cell.row] };
      cell.fill = sampleFill(graphicsPixels, rect, scale, bg);
      if (cell.fill) erase.push(rect);
    }
  }
  for (const id of applyUnderlines(spans, segments, tableSegments)) erase.push(segmentRect(segments[id]));

  const graphics: Graphic[] = [];
  const pageColor = toHex(bg);
  // Trang có màu nền (không trắng): thêm một lớp nền phủ cả trang.
  if (Math.min(...bg) < 243) {
    graphics.push({ x: 0, y: 0, width: base.width, height: base.height, png: await solidPng(pageColor) });
  }
  for (const region of findGraphicRegions(graphicsPixels, scale, bg, erase)) {
    const graphic = await cropToPng(graphicsCanvas, region, scale, bg, true);
    if (graphic) graphics.push(graphic);
  }

  releaseCanvas(full);
  releaseCanvas(graphicsCanvas);
  return { width: base.width, height: base.height, spans, tables, graphics };
}

export async function extractPdf(file: File, options: { ocr?: OcrMode; onProgress?: ProgressHandler } = {}): Promise<PageInput[]> {
  const pdf = await openPdf(file);
  let worker: OcrWorker | null = null;
  const getOcr = async () => {
    if (!worker) {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(["vie", "eng"]);
    }
    return worker;
  };

  try {
    const pages: PageInput[] = [];
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      pages.push(await extractPage(page, options.ocr ?? "auto", getOcr, (stage) => options.onProgress?.({ page: n, total: pdf.numPages, stage })));
      page.cleanup();
    }
    return pages;
  } finally {
    await (worker as OcrWorker | null)?.terminate();
    await closePdf(pdf);
  }
}

/** Đo chiều rộng chữ bằng canvas với đúng font (font cài trên máy, giống font Word sẽ dùng). */
export function createTextMeasurer(): MeasureText {
  const { ctx } = createCanvas(4, 4);
  const cache = new Map<string, number>();
  return (text, font, size) => {
    const css = `${font.italic ? "italic " : ""}${font.bold ? "bold " : ""}100px "${font.family}", serif`;
    const key = `${css}|${text}`;
    let width = cache.get(key);
    if (width === undefined) {
      ctx.font = css;
      width = ctx.measureText(text).width;
      if (cache.size < 20_000) cache.set(key, width);
    }
    return (width * size) / 100;
  };
}
