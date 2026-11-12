/**
 * Ghi mô hình trang (PageModel) ra DOCX: mỗi trang PDF là một section Word cùng khổ giấy,
 * đoạn văn có khoảng cách dòng chính xác, bảng có độ rộng cột cố định, hình đặt nổi đúng toạ độ.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  FrameAnchorType,
  FrameWrap,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  Packer,
  PageOrientation,
  Paragraph,
  SectionType,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  TextWrappingType,
  VerticalAlignTable,
  VerticalPositionRelativeFrom,
  WidthType,
  type ISectionOptions,
} from "docx";
import type { Border, CellModel, Graphic, PageModel, ParagraphModel, RunModel, TableModel } from "./model";
import { CELL_PADDING } from "./layout";

/** pt → twip (1/20 pt) */
const tw = (pt: number) => Math.round(pt * 20);
/** pt → EMU */
const emu = (pt: number) => Math.round(pt * 12700);
/** pt → pixel 96 dpi (đơn vị kích thước ảnh của thư viện docx) */
const px = (pt: number) => Math.max(1, Math.round((pt * 96) / 72));

const ALIGN = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
} as const;

function textRun(run: Extract<RunModel, { kind: "text" }>) {
  return new TextRun({
    text: run.text,
    font: { ascii: run.font, hAnsi: run.font, cs: run.font, eastAsia: run.font },
    size: Math.max(2, Math.round(run.size * 2)),
    bold: run.bold,
    boldComplexScript: run.bold,
    italics: run.italic,
    italicsComplexScript: run.italic,
    color: run.color,
    underline: run.underline ? {} : undefined,
    strike: run.strike || undefined,
    superScript: run.script === "super" || undefined,
    subScript: run.script === "sub" || undefined,
    characterSpacing: run.spacing ? tw(run.spacing) : undefined,
  });
}

function runsOf(runs: RunModel[]) {
  return runs.map((run) => {
    if (run.kind === "tab") return new TextRun({ children: [new Tab()] });
    if (run.kind === "break") return new TextRun({ break: 1 });
    return textRun(run);
  });
}

function floatingImage(graphic: Graphic, index: number) {
  return new ImageRun({
    type: "png",
    data: graphic.png,
    transformation: { width: px(graphic.width), height: px(graphic.height) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(graphic.x) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(graphic.y) },
      behindDocument: true,
      allowOverlap: true,
      lockAnchor: true,
      layoutInCell: false,
      wrap: { type: TextWrappingType.NONE },
      zIndex: index,
    },
    altText: { name: `Hình ${index + 1}`, description: "Hình từ PDF", title: `Hình ${index + 1}` },
  });
}

function paragraph(model: ParagraphModel, extra: ImageRun[] = []) {
  const frame = model.frame
    ? {
        type: "absolute" as const,
        position: { x: tw(model.frame.x), y: tw(model.frame.y) },
        width: tw(model.frame.width),
        height: tw(model.frame.height),
        anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.PAGE },
        wrap: FrameWrap.THROUGH,
      }
    : undefined;
  return new Paragraph({
    frame,
    alignment: ALIGN[model.align],
    indent: {
      left: tw(model.indentLeft),
      right: tw(model.indentRight),
      ...(model.firstLine >= 0 ? { firstLine: tw(model.firstLine) } : { hanging: tw(-model.firstLine) }),
    },
    spacing: { before: tw(model.spaceBefore), after: 0, line: Math.max(tw(model.lineHeight), 20), lineRule: LineRuleType.EXACT },
    tabStops: model.tabs.map((tab) => ({
      type: tab.type === "right" ? TabStopType.RIGHT : tab.type === "center" ? TabStopType.CENTER : TabStopType.LEFT,
      position: Math.max(0, tw(tab.position)),
    })),
    widowControl: false,
    children: [...extra, ...runsOf(model.runs)],
  });
}

/** Đoạn rỗng dùng làm khoảng trống có chiều cao chính xác (trước bảng, cuối trang…). */
function spacer(height: number, extra: ImageRun[] = []) {
  return new Paragraph({
    spacing: { before: 0, after: 0, line: Math.max(tw(height), 2), lineRule: LineRuleType.EXACT },
    widowControl: false,
    children: [...extra, new TextRun({ text: "", size: 2 })],
  });
}

function border(value: Border, hidden: boolean) {
  if (!value || hidden) return { style: BorderStyle.NONE, size: 0, color: "auto" };
  return { style: BorderStyle.SINGLE, size: Math.min(96, Math.max(2, Math.round(value.thickness * 8))), color: value.color };
}

function cell(model: CellModel, borderless: boolean) {
  const children = model.paragraphs.length ? model.paragraphs.map((p) => paragraph(p)) : [spacer(1)];
  const pad = borderless ? 0 : tw(CELL_PADDING);
  return new TableCell({
    children,
    columnSpan: model.colSpan > 1 ? model.colSpan : undefined,
    rowSpan: model.rowSpan > 1 ? model.rowSpan : undefined,
    width: { size: tw(model.width), type: WidthType.DXA },
    verticalAlign: model.verticalAlign === "center" ? VerticalAlignTable.CENTER : model.verticalAlign === "bottom" ? VerticalAlignTable.BOTTOM : VerticalAlignTable.TOP,
    margins: { top: 0, bottom: 0, left: pad, right: pad },
    shading: model.fill ? { type: ShadingType.CLEAR, color: "auto", fill: model.fill } : undefined,
    borders: {
      top: border(model.borders.top, borderless),
      bottom: border(model.borders.bottom, borderless),
      left: border(model.borders.left, borderless),
      right: border(model.borders.right, borderless),
    },
  });
}

function table(model: TableModel, marginLeft: number) {
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: tw(model.columnWidths.reduce((sum, w) => sum + w, 0)), type: WidthType.DXA },
    columnWidths: model.columnWidths.map(tw),
    indent: { size: tw(model.left - marginLeft), type: WidthType.DXA },
    borders: {
      top: border(null, true),
      bottom: border(null, true),
      left: border(null, true),
      right: border(null, true),
      insideHorizontal: border(null, true),
      insideVertical: border(null, true),
    },
    rows: model.rows.map(
      (row) =>
        new TableRow({
          height: { value: Math.max(tw(row.height), 20), rule: HeightRule.ATLEAST },
          cantSplit: true,
          children: row.cells.map((c) => cell(c, model.borderless)),
        }),
    ),
  });
}

export function buildSection(page: PageModel): ISectionOptions {
  const landscape = page.width > page.height;
  const images = page.graphics.map(floatingImage);
  const children: Array<Paragraph | Table> = [];

  page.blocks.forEach((block, index) => {
    // Hình nổi được neo vào đoạn đầu tiên của trang (vị trí tính theo trang nên không phụ thuộc đoạn neo).
    const anchor = index === 0 ? images : [];
    if (block.kind === "paragraph") {
      children.push(paragraph(block, anchor));
    } else {
      if (block.spaceBefore >= 1 || anchor.length) children.push(spacer(Math.max(block.spaceBefore, 1), anchor));
      children.push(table(block, page.margins.left));
    }
  });
  if (page.blocks.length === 0) children.push(spacer(1, images));
  // Word bắt buộc có một đoạn sau bảng ở cuối section.
  if (page.blocks[page.blocks.length - 1]?.kind === "table") children.push(spacer(1));

  return {
    properties: {
      type: SectionType.NEXT_PAGE,
      page: {
        size: {
          width: tw(landscape ? page.height : page.width),
          height: tw(landscape ? page.width : page.height),
          orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
        },
        margin: {
          top: tw(page.margins.top),
          right: tw(page.margins.right),
          bottom: tw(page.margins.bottom),
          left: tw(page.margins.left),
          header: 0,
          footer: 0,
          gutter: 0,
        },
      },
    },
    children,
  };
}

/** Font dùng nhiều nhất → font mặc định của tài liệu (chữ gõ thêm sẽ cùng kiểu). */
function dominantFont(pages: PageModel[]) {
  const counts = new Map<string, number>();
  const visit = (runs: RunModel[]) => {
    for (const run of runs) if (run.kind === "text") counts.set(`${run.font}|${run.size}`, (counts.get(`${run.font}|${run.size}`) ?? 0) + run.text.length);
  };
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.kind === "paragraph") visit(block.runs);
      else for (const row of block.rows) for (const c of row.cells) for (const p of c.paragraphs) visit(p.runs);
    }
  }
  const [key] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["Times New Roman|12"];
  const [font, size] = key.split("|");
  return { font, size: Number(size) };
}

export async function writeDocx(pages: PageModel[], meta: { title: string }): Promise<Blob> {
  const base = dominantFont(pages);
  const doc = new Document({
    title: meta.title,
    creator: "IT Tool Hub – Chuyển PDF sang Word",
    compatibility: { version: 15, doNotExpandShiftReturn: true },
    styles: {
      default: {
        document: {
          run: { font: { ascii: base.font, hAnsi: base.font, cs: base.font, eastAsia: base.font }, size: Math.round(base.size * 2) },
          paragraph: { spacing: { before: 0, after: 0 } },
        },
      },
    },
    sections: pages.map(buildSection),
  });
  return Packer.toBlob(doc);
}
