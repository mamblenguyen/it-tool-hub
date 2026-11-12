/**
 * Đọc PDF bằng engine của Chuyển PDF sang Word (chạy trên trình duyệt): dựng lại đoạn văn và bảng
 * từ vị trí chữ, tự OCR trang scan. Thư viện chỉ được tải khi thực sự mở PDF.
 */
import type { PageModel, ParagraphModel, RunModel, TableModel } from "@/modules/pdf-to-word/model";
import { plainStyle, type DocBlock, type ParagraphStyle, type ParsedDocument } from "./model";
import { cleanPdfPages, type PdfPageBlocks, type PositionedBlock } from "./pdf-clean";

export type ReadProgress = (info: { page: number; total: number; stage: string }) => void;

const runsText = (runs: RunModel[]) => runs.map((run) => (run.kind === "text" ? run.text : " ")).join("");

function paragraphBlock(paragraph: ParagraphModel): PositionedBlock | null {
  const text = runsText(paragraph.runs).trim();
  if (!text) return null;
  const textRuns = paragraph.runs.filter((run): run is Extract<RunModel, { kind: "text" }> => run.kind === "text" && run.text.trim().length > 0);
  const style: ParagraphStyle = {
    ...plainStyle(),
    align: paragraph.align,
    bold: textRuns.length > 0 && textRuns.every((run) => run.bold),
  };
  return { block: { kind: "paragraph", text, style }, top: paragraph.top, bottom: paragraph.bottom };
}

/** Bảng có kẻ → bảng; bảng không viền (bố cục nhiều cột) → các đoạn theo thứ tự đọc từng cột. */
function tableBlocks(table: TableModel): PositionedBlock[] {
  if (table.borderless) {
    return table.rows.flatMap((row) => row.cells.flatMap((cell) => cell.paragraphs.map(paragraphBlock).filter((b): b is PositionedBlock => b !== null)));
  }
  // Chèn ô trống ở chỗ bị ô gộp dọc phía trên che (giống cách DOCX lưu) để cột khớp nhau khi so.
  const columns = table.columnWidths.length;
  const covered = new Array<number>(columns).fill(0);
  const rows: string[][] = [];
  for (const row of table.rows) {
    const cells: string[] = [];
    let queue = [...row.cells];
    let col = 0;
    while (col < columns) {
      if (covered[col] > 0) {
        covered[col] -= 1;
        cells.push("");
        col += 1;
        continue;
      }
      const cell = queue[0];
      if (!cell) break;
      queue = queue.slice(1);
      cells.push(cell.paragraphs.map((p) => runsText(p.runs).trim()).filter(Boolean).join("\n"));
      for (let k = 0; k < cell.colSpan; k += 1) if (cell.rowSpan > 1 && col + k < columns) covered[col + k] = cell.rowSpan - 1;
      col += cell.colSpan;
    }
    rows.push(cells);
  }
  const block: DocBlock = { kind: "table", rows };
  return [{ block, top: table.top, bottom: table.bottom }];
}

/** Trang đã dựng bố cục (engine PDF to Word) → dãy khối để so sánh, đã bỏ số trang/đầu/chân trang. */
export function blocksFromPages(models: PageModel[]): { blocks: DocBlock[]; removed: number } {
  const pages: PdfPageBlocks[] = models.map((model) => ({
    height: model.height,
    blocks: model.blocks
      .flatMap((block) => (block.kind === "paragraph" ? [paragraphBlock(block)] : tableBlocks(block)))
      .filter((b): b is PositionedBlock => b !== null)
      .sort((a, b) => a.top - b.top),
  }));
  return cleanPdfPages(pages);
}

export async function readPdf(file: File, onProgress?: ReadProgress, maxPages = Infinity): Promise<ParsedDocument> {
  const [{ extractPdf }, { documentMargins, layoutPage }] = await Promise.all([import("@/modules/pdf-to-word/extract"), import("@/modules/pdf-to-word/layout")]);

  if (Number.isFinite(maxPages)) {
    // Đếm trang trước (nhanh) để không phải chờ đọc / OCR cả tài liệu rồi mới báo quá dài.
    const { openPdf, closePdf } = await import("@/modules/pdf-to-word/pdfjs");
    let pages = 0;
    try {
      const pdf = await openPdf(file);
      pages = pdf.numPages;
      await closePdf(pdf);
    } catch {
      pages = 0; // lỗi đọc sẽ được báo rõ ở bước dưới
    }
    if (pages > maxPages) throw new Error(`"${file.name}" có ${pages} trang, vượt giới hạn ${maxPages} trang mỗi tài liệu.`);
  }

  const ocrPages = new Set<number>();
  let inputs;
  try {
    inputs = await extractPdf(file, {
      ocr: "auto",
      onProgress: (info) => {
        if (/OCR/i.test(info.stage)) ocrPages.add(info.page);
        onProgress?.(info);
      },
    });
  } catch (error) {
    const message = error instanceof Error ? `${error.name} ${error.message}` : "";
    if (/password/i.test(message)) throw new Error(`"${file.name}" được bảo vệ bằng mật khẩu. Hãy gỡ mật khẩu rồi thử lại.`);
    throw new Error(`Không đọc được "${file.name}". File PDF có thể bị hỏng.`);
  }

  const margins = documentMargins(inputs);
  const { blocks, removed } = blocksFromPages(inputs.map((input) => layoutPage(input, { documentMargins: margins })));
  const notes: string[] = [];
  if (ocrPages.size > 0) notes.push(`${ocrPages.size} trang là bản scan, chữ được nhận dạng bằng OCR nên có thể sai vài ký tự. Hãy kiểm tra lại những thay đổi nhỏ ở các trang này.`);
  if (removed > 0) notes.push(`Đã bỏ qua ${removed} dòng số trang / đầu trang / chân trang.`);
  return { name: file.name, format: "pdf", blocks, notes };
}
