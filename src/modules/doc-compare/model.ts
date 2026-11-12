/** Tài liệu sau khi đọc: dãy khối (đoạn văn, bảng) theo thứ tự đọc. */

export type ParagraphStyle = {
  bold: boolean;
  align: "left" | "center" | "right" | "justify";
  heading: boolean;
};

export type DocParagraph = { kind: "paragraph"; text: string; style: ParagraphStyle };

/** Bảng: mỗi ô là văn bản (các đoạn trong ô nối bằng xuống dòng). */
export type DocTable = { kind: "table"; rows: string[][] };

export type DocBlock = DocParagraph | DocTable;

export type ParsedDocument = {
  name: string;
  format: "docx" | "pdf";
  blocks: DocBlock[];
  /** Ghi chú khi đọc (vd. trang được OCR, có Track Changes chưa duyệt…) */
  notes: string[];
};

export const plainStyle = (): ParagraphStyle => ({ bold: false, align: "left", heading: false });
