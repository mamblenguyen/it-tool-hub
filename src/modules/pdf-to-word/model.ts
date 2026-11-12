/**
 * Mô hình trung gian giữa PDF và DOCX. Mọi toạ độ tính bằng point (1/72 inch),
 * gốc ở góc TRÊN-TRÁI trang (y tăng xuống dưới).
 */
import type { FontStyle } from "./fonts";

/** Một mẩu chữ liền mạch trong PDF (một text item của pdf.js hoặc một từ OCR). */
export type TextSpan = {
  text: string;
  x: number;
  /** Đường chân chữ (baseline) */
  baseline: number;
  width: number;
  /** Cỡ chữ (pt) */
  size: number;
  font: FontStyle;
  /** Màu dạng RRGGBB */
  color: string;
  underline?: boolean;
  strike?: boolean;
};

/** Đoạn thẳng ngang/dọc vẽ trên trang (đường kẻ bảng, gạch chân…). */
export type Segment = {
  orientation: "h" | "v";
  /** Ngang: x1 < x2, y1 = y2 = tâm đường. Dọc: y1 < y2, x1 = x2. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  color: string;
};

/** Hình, logo, con dấu, nền màu… cắt từ trang, đặt nổi đúng vị trí. */
export type Graphic = {
  x: number;
  y: number;
  width: number;
  height: number;
  png: Uint8Array;
};

export type Border = { thickness: number; color: string } | null;

export type GridCell = {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  borders: { top: Border; bottom: Border; left: Border; right: Border };
  fill: string | null;
};

/** Bảng dựng từ các đường kẻ: lưới xs × ys và các ô (đã gộp). */
export type TableGrid = {
  xs: number[];
  ys: number[];
  cells: GridCell[];
  /** Chỉ số các segment tạo nên bảng (để không vẽ lại thành hình) */
  segmentIds: number[];
};

export type PageInput = {
  width: number;
  height: number;
  spans: TextSpan[];
  tables: TableGrid[];
  graphics: Graphic[];
};

/* ---------------------------- Kết quả bố cục ---------------------------- */

export type RunModel =
  | {
      kind: "text";
      text: string;
      font: string;
      size: number;
      bold: boolean;
      italic: boolean;
      color: string;
      underline: boolean;
      strike: boolean;
      script: "super" | "sub" | null;
      /** Giãn/co khoảng cách ký tự (pt), để dòng chữ trong Word rộng đúng như PDF */
      spacing: number;
    }
  | { kind: "tab" }
  | { kind: "break" };

export type TabStopModel = { position: number; type: "left" | "right" | "center" };

export type ParagraphModel = {
  kind: "paragraph";
  runs: RunModel[];
  align: "left" | "center" | "right" | "justify";
  indentLeft: number;
  indentRight: number;
  /** > 0: thụt dòng đầu, < 0: thụt treo (hanging) */
  firstLine: number;
  spaceBefore: number;
  /** Khoảng cách dòng chính xác (pt) */
  lineHeight: number;
  tabs: TabStopModel[];
  /** Vị trí trên trang — dùng để tính khoảng cách giữa các khối */
  top: number;
  bottom: number;
  /** Mép trái/phải thật của chữ */
  left: number;
  right: number;
  /** Đoạn nằm song song với khối khác: đặt tuyệt đối theo toạ độ trang (khung frame của Word) */
  frame?: { x: number; y: number; width: number; height: number };
};

export type CellModel = {
  colSpan: number;
  /** Số hàng ô này chiếm (ô gộp dọc); các hàng bên dưới không lặp lại ô này */
  rowSpan: number;
  width: number;
  verticalAlign: "top" | "center" | "bottom";
  borders: GridCell["borders"];
  fill: string | null;
  paragraphs: ParagraphModel[];
};

export type TableModel = {
  kind: "table";
  left: number;
  columnWidths: number[];
  rows: { height: number; cells: CellModel[] }[];
  /** Bảng không viền dùng để giữ bố cục nhiều cột */
  borderless: boolean;
  spaceBefore: number;
  top: number;
  bottom: number;
};

export type BlockModel = ParagraphModel | TableModel;

export type PageModel = {
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
  blocks: BlockModel[];
  graphics: Graphic[];
};

/** Đo chiều rộng chữ với font cho trước (pt). Trả về null nếu không đo được. */
export type MeasureText = (text: string, font: { family: string; bold: boolean; italic: boolean }, size: number) => number | null;
