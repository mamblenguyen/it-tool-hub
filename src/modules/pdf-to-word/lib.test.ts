import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { writeDocx } from "./docx-writer";
import { resolveFont } from "./fonts";
import { buildParagraphs, detectColumnRegions, groupLines, layoutPage } from "./layout";
import type { ParagraphModel, Segment, TableModel, TextSpan } from "./model";
import { detectSegments, findGraphicRegions, sampleTextColor } from "./raster";
import { applyUnderlines, detectTables } from "./tables";

const times = { family: "Times New Roman", bold: false, italic: false };

/** Mẩu chữ giả lập: chiều rộng ~0.5em mỗi ký tự. */
function span(text: string, x: number, baseline: number, size = 12, extra: Partial<TextSpan> = {}): TextSpan {
  return { text, x, baseline, width: text.length * size * 0.5, size, font: times, color: "000000", ...extra };
}

const textOf = (paragraph: ParagraphModel) => paragraph.runs.map((run) => (run.kind === "text" ? run.text : run.kind === "tab" ? "\t" : "\n")).join("");

describe("resolveFont", () => {
  it("maps PostScript font names to Word fonts with style", () => {
    expect(resolveFont("ABCDEF+TimesNewRomanPS-BoldItalicMT")).toEqual({ family: "Times New Roman", bold: true, italic: true });
    expect(resolveFont("ArialMT")).toEqual({ family: "Arial", bold: false, italic: false });
    expect(resolveFont("Calibri-Bold")).toEqual({ family: "Calibri", bold: true, italic: false });
    expect(resolveFont("MyriadPro-Regular").family).toBe("Myriad Pro");
    expect(resolveFont("Helvetica-Oblique")).toEqual({ family: "Arial", bold: false, italic: true });
  });

  it("guesses a family for anonymous embedded fonts", () => {
    expect(resolveFont("F1", { serif: false }).family).toBe("Arial");
    expect(resolveFont("g_d0_f2", { bold: true })).toEqual({ family: "Times New Roman", bold: true, italic: false });
  });
});

describe("paragraph layout", () => {
  const colLeft = 72;
  const colRight = 523;

  it("joins wrapped lines into one justified paragraph with exact line spacing", () => {
    const words = "Đây là đoạn văn bản dài được canh đều hai bên trong file PDF gốc";
    const lines = groupLines([
      span(words, 72, 100, 12, { width: 451 }),
      span(words, 72, 114, 12, { width: 451 }),
      span("dòng cuối ngắn.", 72, 128),
    ]);
    const paragraphs = buildParagraphs(lines, colLeft, colRight);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toMatchObject({ align: "justify", lineHeight: 14, indentLeft: 0, firstLine: 0 });
    expect(textOf(paragraphs[0])).toBe(`${words} ${words} dòng cuối ngắn.`);
  });

  it("detects a first-line indent", () => {
    const lines = groupLines([span("x".repeat(70), 108, 100, 12, { width: 415 }), span("y".repeat(75), 72, 114, 12, { width: 451 }), span("end", 72, 128)]);
    const [paragraph] = buildParagraphs(lines, colLeft, colRight);
    expect(paragraph.firstLine).toBeCloseTo(36);
    expect(paragraph.indentLeft).toBe(0);
  });

  it("centres a title and right-aligns a date line", () => {
    const title = "HỢP ĐỒNG THUÊ NHÀ";
    const titleWidth = 160;
    const lines = groupLines([
      span(title, (colLeft + colRight) / 2 - titleWidth / 2, 100, 16, { width: titleWidth }),
      span("Hà Nội, ngày 11 tháng 11 năm 2026", colRight - 200, 140, 12, { width: 200 }),
    ]);
    const [heading, date] = buildParagraphs(lines, colLeft, colRight);
    expect(heading.align).toBe("center");
    expect(date.align).toBe("right");
  });

  it("keeps far-apart pieces on one line in place with tab stops", () => {
    const lines = groupLines([span("Bên A:", 72, 100), span("Bên B:", 350, 100)]);
    const [paragraph] = buildParagraphs(lines, colLeft, colRight);
    expect(textOf(paragraph)).toBe("Bên A:\tBên B:");
    expect(paragraph.tabs).toEqual([{ position: 278, type: "left" }]);
  });

  it("marks smaller raised text as superscript", () => {
    const lines = groupLines([span("m", 72, 100), span("2", 78, 96, 7)]);
    const [paragraph] = buildParagraphs(lines, colLeft, colRight);
    const runs = paragraph.runs.filter((run) => run.kind === "text");
    expect(runs.map((run) => run.kind === "text" && run.script)).toEqual([null, "super"]);
  });

  it("condenses character spacing when Word would render the line wider than the PDF", () => {
    const lines = groupLines([span("abcdefghij", 72, 100, 12, { width: 60 })]);
    const measure = (text: string) => text.length * 7; // rộng hơn PDF (6pt/ký tự)
    const [paragraph] = buildParagraphs(lines, colLeft, 135, { measure });
    const run = paragraph.runs[0];
    expect(run.kind === "text" && run.spacing).toBeLessThan(0);
  });

  it("finds a two-column region", () => {
    const lines = groupLines([0, 1, 2, 3].flatMap((i) => [span("Cột trái nội dung", 72, 100 + i * 14, 12, { width: 200 }), span("Cột phải nội dung", 310, 100 + i * 14, 12, { width: 213 })]));
    const regions = detectColumnRegions(lines, colLeft, colRight);
    expect(regions).toHaveLength(1);
    expect(regions[0].gutters[0].a).toBeCloseTo(272);
    expect(regions[0].gutters[0].b).toBeCloseTo(310);
  });
});

describe("tables", () => {
  const h = (y: number, x1: number, x2: number): Segment => ({ orientation: "h", x1, x2, y1: y, y2: y, thickness: 0.5, color: "000000" });
  const v = (x: number, y1: number, y2: number): Segment => ({ orientation: "v", x1: x, x2: x, y1, y2, thickness: 0.5, color: "000000" });

  it("builds a grid and merges cells that have no line between them", () => {
    // 2 hàng × 2 cột, hàng đầu là ô tiêu đề gộp 2 cột (không có đường dọc giữa ở hàng đầu).
    const segments = [h(100, 72, 472), h(130, 72, 472), h(160, 72, 472), v(72, 100, 160), v(472, 100, 160), v(272, 130, 160)];
    const [table] = detectTables(segments, { width: 595, height: 842 });
    expect(table.xs).toEqual([72, 272, 472]);
    expect(table.ys).toEqual([100, 130, 160]);
    expect(table.cells.map((c) => [c.row, c.col, c.rowSpan, c.colSpan])).toEqual([
      [0, 0, 1, 2],
      [1, 0, 1, 1],
      [1, 1, 1, 1],
    ]);
    expect(table.cells[0].borders.top).toEqual({ thickness: 0.5, color: "000000" });
  });

  it("ignores a page frame and puts text into table cells", () => {
    const frame = [h(20, 20, 575), h(822, 20, 575), v(20, 20, 822), v(575, 20, 822)];
    expect(detectTables(frame, { width: 595, height: 842 })).toHaveLength(0);

    const segments = [h(100, 72, 472), h(130, 72, 472), v(72, 100, 130), v(272, 100, 130), v(472, 100, 130)];
    const tables = detectTables(segments, { width: 595, height: 842 });
    const page = layoutPage({ width: 595, height: 842, spans: [span("Ô một", 76, 119), span("Ô hai", 276, 119), span("Bên ngoài", 72, 200)], tables, graphics: [] });
    const table = page.blocks.find((block): block is TableModel => block.kind === "table")!;
    expect(table.rows[0].cells.map((cell) => cell.paragraphs.map(textOf).join(""))).toEqual(["Ô một", "Ô hai"]);
    expect(page.blocks.filter((block) => block.kind === "paragraph").map((p) => textOf(p as ParagraphModel))).toEqual(["Bên ngoài"]);
  });

  it("puts text that sits beside a table into an absolutely positioned frame", () => {
    const segments = [h(100, 72, 272), h(160, 72, 272), v(72, 100, 160), v(272, 100, 160)];
    const tables = detectTables(segments, { width: 595, height: 842 });
    const page = layoutPage({ width: 595, height: 842, spans: [span("Trong bảng", 76, 120), span("Ghi chú bên phải", 320, 120), span("Phía dưới", 72, 200)], tables, graphics: [] });
    const paragraphs = page.blocks.filter((block): block is ParagraphModel => block.kind === "paragraph");
    const beside = paragraphs.find((p) => textOf(p) === "Ghi chú bên phải")!;
    const below = paragraphs.find((p) => textOf(p) === "Phía dưới")!;
    expect(beside.frame).toMatchObject({ x: 320 });
    expect(below.frame).toBeUndefined();
    // "Phía dưới" vẫn nằm đúng chỗ: khoảng cách tính từ đáy bảng, không bị đoạn bên cạnh đẩy xuống.
    expect(below.spaceBefore).toBeCloseTo(below.top - 160, 1);
  });

  it("turns a thin rule just below the baseline into an underline", () => {
    const spans = [span("Gạch chân", 72, 100, 12, { width: 54 })];
    const used = applyUnderlines(spans, [h(101.5, 72, 126)], new Set());
    expect(used).toEqual([0]);
    expect(spans[0].underline).toBe(true);
  });
});

describe("raster analysis", () => {
  function blank(width: number, height: number) {
    return { data: new Uint8ClampedArray(width * height * 4).fill(255), width, height };
  }
  function paint(img: ReturnType<typeof blank>, x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number]) {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) img.data.set([...rgb, 255], (y * img.width + x) * 4);
  }

  it("finds thin rules but not filled boxes", () => {
    const img = blank(200, 100);
    paint(img, 10, 20, 190, 22, [0, 0, 0]); // đường kẻ ngang dày 1pt (scale 2)
    paint(img, 50, 40, 150, 90, [20, 20, 20]); // khối tô đặc
    const segments = detectSegments(img, 2, [255, 255, 255]);
    expect(segments.filter((s) => s.orientation === "h")).toEqual([{ orientation: "h", x1: 5, x2: 95, y1: 10.5, y2: 10.5, thickness: 1, color: "000000" }]);
  });

  it("finds graphic regions and skips erased rules", () => {
    const img = blank(200, 200);
    paint(img, 20, 20, 60, 60, [200, 30, 30]); // logo
    paint(img, 10, 150, 190, 152, [0, 0, 0]); // đường kẻ đã dùng làm bảng
    const regions = findGraphicRegions(img, 2, [255, 255, 255], [{ x: 5, y: 75, width: 90, height: 1 }]);
    expect(regions).toHaveLength(1);
    expect(regions[0].x).toBeCloseTo(9, 0);
    expect(regions[0].width).toBeGreaterThanOrEqual(20);
  });

  it("reads the text colour from the difference between the full and text-less render", () => {
    const graphics = blank(40, 40);
    const full = blank(40, 40);
    paint(full, 10, 10, 30, 14, [200, 0, 0]);
    expect(sampleTextColor(full, graphics, { x: 0, y: 0, width: 20, height: 20 }, 2)).toBe("C80000");
  });
});

describe("docx output", () => {
  it("writes page size, margins, fonts and exact line spacing", async () => {
    const page = layoutPage({
      width: 595.3,
      height: 841.9,
      spans: [span("Xin chào Word", 85, 120, 13, { font: { family: "Arial", bold: true, italic: false }, color: "1F4E79" })],
      tables: [],
      graphics: [],
    });
    const blob = await writeDocx([page], { title: "test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain('w:w="11906"');
    expect(xml).toContain('w:h="16838"');
    expect(xml).toContain('w:left="1700"');
    expect(xml).toContain('w:ascii="Arial"');
    expect(xml).toContain('<w:sz w:val="26"/>');
    expect(xml).toContain('w:val="1F4E79"');
    expect(xml).toContain("<w:b/>");
    expect(xml).toMatch(/w:lineRule="exact"/);
    expect(xml).toContain("Xin chào Word");
  });
});
