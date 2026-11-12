import { AlignmentType, DeletedTextRun, Document, InsertedTextRun, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, VerticalMergeType } from "docx";
import { describe, expect, it } from "vitest";
import { classify, compareDocuments, computeLocations, type ParagraphRow } from "./compare";
import { readDocx } from "./docx-reader";
import { plainStyle, type DocBlock, type ParsedDocument } from "./model";
import { diffKeys } from "./myers";
import { cleanPdfPages, continuesAcrossPage } from "./pdf-clean";
import { DEFAULT_OPTIONS, normalizeDisplay, paragraphKey, tokenize } from "./text";

const p = (text: string): DocBlock => ({ kind: "paragraph", text, style: plainStyle() });
const doc = (blocks: DocBlock[], name = "a.docx"): ParsedDocument => ({ name, format: "docx", blocks, notes: [] });
const rightText = (row: ParagraphRow) => (row.right ?? []).map((s) => s.text).join(" ");

describe("myers diff", () => {
  it("finds the shortest edit script", () => {
    const ops = diffKeys(["a", "b", "c", "d"], ["a", "x", "c", "d", "e"]);
    expect(ops.map((o) => `${o.op}:${o.a0}-${o.a1}/${o.b0}-${o.b1}`)).toEqual(["equal:0-1/0-1", "delete:1-2/1-1", "insert:2-2/1-2", "equal:2-4/2-4", "insert:4-4/4-5"]);
  });

  it("handles empty and identical inputs", () => {
    expect(diffKeys([], ["a"])).toEqual([{ op: "insert", a0: 0, a1: 0, b0: 0, b1: 1 }]);
    expect(diffKeys(["a", "b"], ["a", "b"])).toEqual([{ op: "equal", a0: 0, a1: 2, b0: 0, b1: 2 }]);
  });
});

describe("text normalisation", () => {
  it("ignores whitespace, quote style, dashes and Unicode composition", () => {
    const composed = "Hợp đồng “thuê” nhà – 2026";
    const decomposed = "Hợp  đồng \"thuê\" nhà - 2026".normalize("NFD");
    expect(paragraphKey(composed, DEFAULT_OPTIONS)).toBe(paragraphKey(decomposed, DEFAULT_OPTIONS));
    expect(normalizeDisplay("a ​b\tc")).toBe("a b c");
  });

  it("can ignore case and punctuation", () => {
    const options = { ignoreCase: true, ignorePunctuation: true };
    expect(paragraphKey("Bên A, đồng ý.", options)).toBe(paragraphKey("bên a đồng ý", options));
    expect(tokenize("Xin chào , bạn", options).map((t) => t.text)).toEqual(["Xin", "chào ,", "bạn"]);
  });
});

describe("severity", () => {
  it("flags money, dates, durations, parties and obligations as major", () => {
    expect(classify("15.000.000", "18.000.000", false)).toMatchObject({ severity: "major", categories: ["money"] });
    expect(classify("30 ngày", "15 ngày", false).categories).toContain("duration");
    expect(classify("Bên A", "Bên B", false)).toMatchObject({ severity: "major", categories: ["party"] });
    expect(classify("được", "không được", false).severity).toBe("major");
    expect(classify("10%", "30%", false).categories).toContain("percent");
    expect(classify("NGUYỄN MINH QUANG", "TRẦN VĂN BÌNH", false)).toMatchObject({ severity: "major", categories: ["party"] });
  });

  it("treats spelling and accent fixes as minor", () => {
    expect(classify("thõa", "thỏa", false).severity).toBe("minor");
    expect(classify("Nhà", "nhà", false).severity).toBe("minor");
    expect(classify("căn hộ", "chung cư", false).severity).toBe("normal");
  });
});

describe("locations", () => {
  it("labels blocks by chapter, article and sub-clause", () => {
    const labels = computeLocations([p("Mở đầu"), p("CHƯƠNG II QUYỀN"), p("Điều 5. Thanh toán"), p("5.2. Thời hạn"), p("Nội dung"), { kind: "table", rows: [["a"]] }]);
    expect(labels).toEqual(["Đoạn 1", "Chương II", "Chương II › Điều 5", "Chương II › Điều 5 › 5.2", "Chương II › Điều 5 › 5.2", "Chương II › Điều 5 › 5.2 › Bảng 1"]);
  });
});

describe("compareDocuments", () => {
  const base = [p("Điều 1. Đối tượng"), p("Bên A cho Bên B thuê căn hộ số 302."), p("Điều 2. Giá thuê"), p("Giá thuê là 15.000.000 đồng/tháng, thanh toán trong vòng 30 ngày."), p("Điều 3. Cam kết"), p("Hai bên cam kết thực hiện đúng hợp đồng này.")];

  it("reports nothing for identical documents", () => {
    const result = compareDocuments(doc(base), doc(base));
    expect(result.changes).toHaveLength(0);
    expect(result.rows.every((row) => row.kind === "equal")).toBe(true);
  });

  it("highlights only the changed words, with location and severity", () => {
    const revised = [...base];
    revised[3] = p("Giá thuê là 18.000.000 đồng/tháng, thanh toán trong vòng 15 ngày.");
    const result = compareDocuments(doc(base), doc(revised));
    expect(result.changes.map((c) => [c.before, c.after, c.location, c.severity])).toEqual([
      ["15.000.000", "18.000.000", "Điều 2", "major"],
      ["30", "15", "Điều 2", "major"],
    ]);
    const row = result.rows.find((r) => r.kind === "modified") as ParagraphRow;
    expect(row.right?.filter((s) => s.op === "insert").map((s) => s.text)).toEqual(["18.000.000", "15"]);
    expect(result.changes[0].contextBefore).toBe("Giá thuê là");
  });

  it("detects inserted and deleted paragraphs", () => {
    const revised = [...base.slice(0, 4), p("Bên B đặt cọc 2 tháng tiền thuê, không hoàn lại nếu tự ý chấm dứt."), ...base.slice(4, 5)];
    const result = compareDocuments(doc(base), doc(revised));
    expect(result.changes.map((c) => [c.kind, c.location, c.severity])).toEqual([
      ["insert", "Điều 2", "major"],
      ["delete", "Điều 3", "major"],
    ]);
  });

  it("recognises a moved paragraph instead of a delete + insert", () => {
    const moved = p("Mọi tranh chấp được giải quyết bằng thương lượng giữa hai bên.");
    const original = [...base, moved, p("Điều 4. Hiệu lực")];
    const revised = [base[0], moved, ...base.slice(1), p("Điều 4. Hiệu lực")];
    const result = compareDocuments(doc(original), doc(revised));
    expect(result.changes.map((c) => c.kind)).toEqual(["move"]);
    expect(result.rows.filter((r) => r.kind === "moved-from" || r.kind === "moved-to")).toHaveLength(2);
  });

  it("does not report a paragraph that was only split in two (e.g. PDF page break)", () => {
    const original = [p("Bên B có trách nhiệm giữ gìn tài sản và thanh toán đầy đủ, đúng hạn các khoản phí dịch vụ phát sinh trong thời gian thuê.")];
    const revised = [p("Bên B có trách nhiệm giữ gìn tài sản và thanh toán đầy đủ,"), p("đúng hạn các khoản phí dịch vụ phát sinh trong thời gian thuê.")];
    const result = compareDocuments(doc(original), doc(revised));
    expect(result.changes).toHaveLength(0);
  });

  it("compares tables cell by cell and names the column", () => {
    const table = (price: string, extra = false): DocBlock => ({
      kind: "table",
      rows: [["Phòng", "Đơn giá", "Ghi chú"], ["P302", price, "Có ban công"], ...(extra ? [["P303", "9.000.000", "Hướng phố"]] : [])],
    });
    const result = compareDocuments(doc([p("Điều 2. Bảng giá"), table("8.000.000")]), doc([p("Điều 2. Bảng giá"), table("8.500.000", true)]));
    expect(result.changes.map((c) => [c.kind, c.before, c.after, c.location])).toEqual([
      ["replace", "8.000.000", "8.500.000", "Điều 2 › Bảng 1, hàng 2, cột 2 (Đơn giá)"],
      ["insert", "", "P303 | 9.000.000 | Hướng phố", "Điều 2 › Bảng 1, hàng 3"],
    ]);
  });

  it("respects the ignore-case option", () => {
    const a = doc([p("Bên Thuê thanh toán")]);
    const b = doc([p("bên thuê thanh toán")]);
    expect(compareDocuments(a, b).changes).toHaveLength(1);
    expect(compareDocuments(a, b, { ignoreCase: true, ignorePunctuation: false }).changes).toHaveLength(0);
  });

  it("aligns heavily edited documents without pairing unrelated paragraphs", () => {
    const original = [p("Điều 1. Phạm vi"), p("Nội dung cũ hoàn toàn khác biệt về chủ đề bảo trì máy lạnh."), p("Điều 2. Kết thúc")];
    const revised = [p("Điều 1. Phạm vi"), p("Quy định mới về thời gian nhận phòng lúc 14 giờ."), p("Điều 2. Kết thúc")];
    const result = compareDocuments(doc(original), doc(revised));
    expect(result.changes.map((c) => c.kind).sort()).toEqual(["delete", "insert"]);
    expect(rightText(result.rows.find((r) => r.kind === "inserted") as ParagraphRow)).toContain("14 giờ");
  });
});

describe("readDocx", () => {
  it("reads paragraphs, automatic numbering, tables, styles and accepted track changes", async () => {
    const document = new Document({
      numbering: {
        config: [
          {
            reference: "articles",
            levels: [
              { level: 0, format: LevelFormat.DECIMAL, text: "Điều %1.", alignment: AlignmentType.LEFT },
              { level: 1, format: LevelFormat.LOWER_LETTER, text: "%2)", alignment: AlignmentType.LEFT },
            ],
          },
        ],
      },
      sections: [
        {
          children: [
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "HỢP ĐỒNG THUÊ NHÀ", bold: true })] }),
            new Paragraph({ numbering: { reference: "articles", level: 0 }, children: [new TextRun("Đối tượng")] }),
            new Paragraph({ numbering: { reference: "articles", level: 1 }, children: [new TextRun("Căn hộ 302")] }),
            new Paragraph({ numbering: { reference: "articles", level: 1 }, children: [new TextRun("Nội thất")] }),
            new Paragraph({ numbering: { reference: "articles", level: 0 }, children: [new TextRun("Giá thuê")] }),
            new Paragraph({
              children: [
                new TextRun("Giá thuê là "),
                new DeletedTextRun({ text: "15.000.000", id: 1, author: "A", date: "2026-11-11T00:00:00Z" }),
                new InsertedTextRun({ text: "18.000.000", id: 2, author: "A", date: "2026-11-11T00:00:00Z" }),
                new TextRun(" đồng."),
              ],
            }),
            new Table({
              rows: [
                new TableRow({ children: [new TableCell({ children: [new Paragraph("Phòng")] }), new TableCell({ children: [new Paragraph("Giá")] })] }),
                new TableRow({ children: [new TableCell({ verticalMerge: VerticalMergeType.RESTART, children: [new Paragraph("P302")] }), new TableCell({ children: [new Paragraph("8.000.000")] })] }),
                new TableRow({ children: [new TableCell({ verticalMerge: VerticalMergeType.CONTINUE, children: [new Paragraph("")] }), new TableCell({ children: [new Paragraph("Điện nước riêng")] })] }),
              ],
            }),
          ],
        },
      ],
    });
    const parsed = await readDocx(await Packer.toBuffer(document), "test.docx");
    const texts = parsed.blocks.map((b) => (b.kind === "paragraph" ? b.text : b.rows));
    expect(texts).toEqual([
      "HỢP ĐỒNG THUÊ NHÀ",
      "Điều 1. Đối tượng",
      "a) Căn hộ 302",
      "b) Nội thất",
      "Điều 2. Giá thuê",
      "Giá thuê là 18.000.000 đồng.",
      [["Phòng", "Giá"], ["P302", "8.000.000"], ["", "Điện nước riêng"]],
    ]);
    expect(parsed.blocks[0]).toMatchObject({ style: { align: "center", bold: true } });
    expect(parsed.notes.join(" ")).toContain("Track Changes");
  });

  it("rejects files that are not DOCX with a helpful message", async () => {
    await expect(readDocx(new TextEncoder().encode("not a zip"), "old.doc")).rejects.toThrow(/\.docx/);
  });
});

describe("PDF clean-up", () => {
  const block = (text: string, top: number) => ({ block: p(text), top, bottom: top + 14 });

  it("drops page numbers and repeated headers, and joins paragraphs split across pages", () => {
    const pages = [1, 2, 3].map((n) => ({
      height: 842,
      blocks: [block("CÔNG TY 365HOME – HỢP ĐỒNG", 30), block(n === 2 ? "trong thời hạn thuê." : n === 1 ? "Điều 1. Bên B phải thanh toán" : "Điều 2. Hiệu lực", 100), block(n === 1 ? "đúng hạn và đầy đủ" : "Nội dung", 700), block(`Trang ${n}/3`, 815)],
    }));
    const { blocks, removed } = cleanPdfPages(pages);
    expect(removed).toBe(6);
    expect(blocks.map((b) => (b.kind === "paragraph" ? b.text : ""))).toEqual(["Điều 1. Bên B phải thanh toán", "đúng hạn và đầy đủ trong thời hạn thuê.", "Nội dung", "Điều 2. Hiệu lực", "Nội dung"]);
  });

  it("does not join a finished sentence or a new clause", () => {
    expect(continuesAcrossPage("đã ký kết.", "các bên")).toBe(false);
    expect(continuesAcrossPage("thanh toán", "Điều 3. Hiệu lực")).toBe(false);
    expect(continuesAcrossPage("bao gồm:", "a) tiền điện")).toBe(false);
    expect(continuesAcrossPage("phí dịch vụ,", "Tiền điện")).toBe(true);
  });
});

describe("track-changes export", () => {
  const textOf = (blocks: DocBlock[]) => blocks.map((b) => (b.kind === "paragraph" ? b.text : b.rows.map((r) => r.join(" | ")).join(" / ")));

  it("round-trips: accept all = revised document, reject all = original document", async () => {
    const { buildTrackChangesDocx } = await import("./export");
    const JSZip = (await import("jszip")).default;
    const original = doc([
      p("Điều 1. Đối tượng"),
      p("Bên A cho Bên B thuê căn hộ số 302 tại tầng 3."),
      p("Mọi tranh chấp được giải quyết bằng thương lượng giữa hai bên."),
      p("Điều 2. Giá thuê là 15.000.000 đồng/tháng."),
      { kind: "table", rows: [["Phòng", "Giá"], ["P302", "8.000.000"]] },
      p("Điều khoản cũ sẽ bị xoá hoàn toàn khỏi bản mới."),
    ]);
    const revised = doc([
      p("Điều 1. Đối tượng"),
      p("Mọi tranh chấp được giải quyết bằng thương lượng giữa hai bên."),
      p("Bên A cho Bên B thuê căn hộ số 305 tại tầng 3, có ban công."),
      p("Điều 2. Giá thuê là 18.000.000 đồng/tháng."),
      { kind: "table", rows: [["Phòng", "Giá"], ["P302", "8.500.000"]] },
      p("Điều 3. Bên B đặt cọc hai tháng."),
    ]);
    const result = compareDocuments(original, revised);
    const blob = await buildTrackChangesDocx(result);
    const bytes = new Uint8Array(await blob.arrayBuffer());

    const accepted = await readDocx(bytes, "x.docx");
    expect(textOf(accepted.blocks)).toEqual(textOf(revised.blocks));

    // "Reject all": bỏ phần thêm, giữ phần xoá.
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    const rejectedXml = xml.replace(/<w:ins\b[\s\S]*?<\/w:ins>/g, "").replace(/<w:del\b[^>]*>([\s\S]*?)<\/w:del>/g, "$1").replace(/w:delText/g, "w:t");
    zip.file("word/document.xml", rejectedXml);
    const rejected = await readDocx(await zip.generateAsync({ type: "uint8array" }), "y.docx");
    expect(textOf(rejected.blocks).filter(Boolean)).toEqual(textOf(original.blocks));
  });

  it("builds the review report and the plain-text list", async () => {
    const { buildReportDocx, changesAsText } = await import("./export");
    const result = compareDocuments(doc([p("Điều 2. Giá 15.000.000 đồng.")]), doc([p("Điều 2. Giá 18.000.000 đồng.")]));
    const reviews = { [result.changes[0].id]: { status: "discuss" as const, note: "Đề nghị giữ giá cũ" } };
    expect(changesAsText(result, reviews)).toContain('1. [Quan trọng] Điều 2 – Sửa\n   "15.000.000" → "18.000.000"\n   Ghi chú: Đề nghị giữ giá cũ');
    const blob = await buildReportDocx(result, reviews);
    const JSZip = (await import("jszip")).default;
    const xml = await (await JSZip.loadAsync(await blob.arrayBuffer())).file("word/document.xml")!.async("string");
    expect(xml).toContain("BÁO CÁO SO SÁNH TÀI LIỆU");
    expect(xml).toContain("Cần trao đổi");
    expect(xml).toContain('w:orient="landscape"');
  });
});
