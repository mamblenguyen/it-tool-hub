/**
 * Xuất kết quả so sánh:
 * - DOCX có Track Changes thật (w:ins / w:del): mở bằng Word là Accept / Reject được từng chỗ;
 * - báo cáo DOCX: tóm tắt + bảng danh sách thay đổi (kèm trạng thái duyệt và ghi chú);
 * - danh sách thay đổi dạng chữ để dán vào email / Zalo.
 */
import {
  AlignmentType,
  BorderStyle,
  DeletedTextRun,
  Document,
  HeadingLevel,
  InsertedTextRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow as DocxTableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from "docx";
import type { Change, CompareResult, Segment, Severity } from "./compare";
import type { ParagraphStyle } from "./model";

export type ReviewStatus = "new" | "reviewed" | "accepted" | "discuss";
export type Review = { status: ReviewStatus; note: string };

export const SEVERITY_LABEL: Record<Severity, string> = { major: "Quan trọng", normal: "Thường", minor: "Nhỏ" };
export const KIND_LABEL: Record<Change["kind"], string> = { insert: "Thêm", delete: "Xoá", replace: "Sửa", move: "Chuyển chỗ" };
export const STATUS_LABEL: Record<ReviewStatus, string> = { new: "Chưa xem", reviewed: "Đã xem", accepted: "Chấp nhận", discuss: "Cần trao đổi" };

const FONT = "Times New Roman";
const AUTHOR = "IT Tool Hub – So sánh tài liệu";

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED } as const;

/** Đoạn văn Word từ các đoạn hiển thị: giữ nguyên → chữ thường, xoá → w:del, thêm → w:ins. */
function trackedParagraphs(segments: Segment[], style: ParagraphStyle | undefined, nextId: () => number, date: string): Paragraph[] {
  const paragraphs: ParagraphChild[][] = [[]];
  segments.forEach((segment, index) => {
    if (segment.paragraphStart && index > 0) paragraphs.push([]);
    const current = paragraphs[paragraphs.length - 1];
    const text = current.length > 0 ? ` ${segment.text}` : segment.text;
    const run = { text, bold: style?.bold, font: FONT };
    if (segment.op === "insert") current.push(new InsertedTextRun({ ...run, id: nextId(), author: AUTHOR, date }));
    else if (segment.op === "delete") current.push(new DeletedTextRun({ ...run, id: nextId(), author: AUTHOR, date }));
    else current.push(new TextRun(run));
  });
  return paragraphs.map((children) => new Paragraph({ alignment: ALIGN[style?.align ?? "left"], spacing: { after: 120 }, children }));
}

export async function buildTrackChangesDocx(result: CompareResult): Promise<Blob> {
  const date = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  let id = 0;
  const nextId = () => (id += 1);
  const children: Array<Paragraph | Table> = [];

  for (const row of result.rows) {
    if (row.blockKind === "paragraph") {
      // Đoạn chuyển tới vị trí mới: với Word, toàn bộ đoạn ở chỗ mới là phần được thêm vào.
      const segments = row.kind === "moved-to" ? (row.right ?? []).map((seg) => ({ ...seg, op: "insert" as const })) : row.unified;
      children.push(...trackedParagraphs(segments, row.rightStyle ?? row.leftStyle, nextId, date));
      continue;
    }
    const columns = Math.max(1, ...row.rows.map((r) => r.cells.length));
    children.push(
      new Table({
        layout: TableLayoutType.AUTOFIT,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: row.rows.map(
          (tableRow) =>
            new DocxTableRow({
              children: Array.from({ length: columns }, (_, c) => {
                const cell = tableRow.cells[c];
                const segments = cell?.unified ?? [];
                return new TableCell({ children: segments.length ? trackedParagraphs(segments, undefined, nextId, date) : [new Paragraph("")] });
              }),
            }),
        ),
      }),
    );
    children.push(new Paragraph(""));
  }

  const doc = new Document({
    creator: AUTHOR,
    title: `So sánh: ${result.original.name} → ${result.revised.name}`,
    styles: { default: { document: { run: { font: FONT, size: 26 } } } },
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

const SEVERITY_COLOR: Record<Severity, string> = { major: "C00000", normal: "1F4E79", minor: "7F7F7F" };

function cell(text: string, options: { bold?: boolean; fill?: string; color?: string; width?: number } = {}) {
  return new TableCell({
    width: options.width ? { size: options.width, type: WidthType.PERCENTAGE } : undefined,
    shading: options.fill ? { type: ShadingType.CLEAR, color: "auto", fill: options.fill } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: text.split("\n").map((line) => new Paragraph({ children: [new TextRun({ text: line, bold: options.bold, color: options.color, font: FONT, size: 20 })] })),
  });
}

export async function buildReportDocx(result: CompareResult, reviews: Record<number, Review>, meta: { author?: string } = {}): Promise<Blob> {
  const now = new Date();
  const s = result.stats;
  const border = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };

  const info = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    rows: [
      ["Bản gốc", `${result.original.name} (${result.original.format.toUpperCase()})`],
      ["Bản mới", `${result.revised.name} (${result.revised.format.toUpperCase()})`],
      ["Thời gian so sánh", now.toLocaleString("vi-VN")],
      ...(meta.author ? [["Người thực hiện", meta.author]] : []),
      ["Tổng số thay đổi", `${result.changes.length} (Thêm ${s.insert} · Xoá ${s.delete} · Sửa ${s.replace} · Chuyển chỗ ${s.move})`],
      ["Mức độ", `Quan trọng ${s.major} · Thường ${s.normal} · Nhỏ ${s.minor}`],
    ].map(([k, v]) => new DocxTableRow({ children: [cell(k, { bold: true, fill: "F2F2F2", width: 28 }), cell(v, { width: 72 })] })),
  });

  const header = ["#", "Vị trí", "Loại", "Nội dung cũ", "Nội dung mới", "Mức độ", "Trạng thái / Ghi chú"];
  const list = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    rows: [
      new DocxTableRow({ tableHeader: true, children: header.map((h) => cell(h, { bold: true, fill: "1F4E79", color: "FFFFFF" })) }),
      ...result.changes.map((change, index) => {
        const review = reviews[change.id];
        const status = review ? STATUS_LABEL[review.status] : STATUS_LABEL.new;
        return new DocxTableRow({
          cantSplit: true,
          children: [
            cell(String(index + 1), { width: 4 }),
            cell(change.location, { width: 14 }),
            cell(KIND_LABEL[change.kind], { width: 8 }),
            cell(change.kind === "move" ? change.before : change.before || "—", { width: 27, color: change.before ? "C00000" : undefined }),
            cell(change.kind === "move" ? "(chuyển sang vị trí mới)" : change.after || "—", { width: 27, color: change.after ? "2E7D32" : undefined }),
            cell(SEVERITY_LABEL[change.severity], { width: 8, bold: change.severity === "major", color: SEVERITY_COLOR[change.severity] }),
            cell(`${status}${review?.note ? `\n${review.note}` : ""}`, { width: 12 }),
          ],
        });
      }),
    ],
  });

  const notes = [...result.original.notes.map((n) => `Bản gốc: ${n}`), ...result.revised.notes.map((n) => `Bản mới: ${n}`)];
  const doc = new Document({
    creator: AUTHOR,
    title: "Báo cáo so sánh tài liệu",
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [
      {
        // Khổ A4 ngang (thư viện tự đảo rộng/cao khi chọn LANDSCAPE).
        properties: { page: { size: { orientation: PageOrientation.LANDSCAPE, width: 11906, height: 16838 }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "BÁO CÁO SO SÁNH TÀI LIỆU", bold: true, font: FONT, size: 32 })] }),
          new Paragraph(""),
          info,
          ...notes.map((n) => new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: `Lưu ý: ${n}`, italics: true, size: 20, font: FONT })] })),
          new Paragraph({ spacing: { before: 240, after: 120 }, children: [new TextRun({ text: "DANH SÁCH THAY ĐỔI", bold: true, font: FONT, size: 24 })] }),
          result.changes.length ? list : new Paragraph({ children: [new TextRun({ text: "Hai tài liệu giống nhau về nội dung.", font: FONT })] }),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

/** Danh sách thay đổi dạng chữ (dán vào email / Zalo). */
export function changesAsText(result: CompareResult, reviews: Record<number, Review>, onlyIds?: Set<number>): string {
  const lines = [`So sánh "${result.original.name}" → "${result.revised.name}": ${result.changes.length} thay đổi (${result.stats.major} quan trọng).`, ""];
  result.changes
    .filter((change) => !onlyIds || onlyIds.has(change.id))
    .forEach((change, index) => {
      const head = `${index + 1}. [${SEVERITY_LABEL[change.severity]}] ${change.location} – ${KIND_LABEL[change.kind]}`;
      let body: string;
      if (change.kind === "replace") body = `"${change.before}" → "${change.after}"`;
      else if (change.kind === "insert") body = `Thêm: "${change.after}"`;
      else if (change.kind === "delete") body = `Xoá: "${change.before}"`;
      else body = `Chuyển chỗ đoạn: "${change.before.slice(0, 120)}${change.before.length > 120 ? "…" : ""}"`;
      const note = reviews[change.id]?.note ? `\n   Ghi chú: ${reviews[change.id].note}` : "";
      lines.push(`${head}\n   ${body}${note}`);
    });
  return lines.join("\n");
}
