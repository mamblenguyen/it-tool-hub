/**
 * Đọc DOCX trực tiếp từ XML (không qua chuyển đổi nên chính xác tuyệt đối):
 * đoạn văn, bảng, ô bảng, textbox, đánh số tự động (1., a), Điều 1…), và Track Changes có sẵn
 * (lấy nội dung SAU khi chấp nhận thay đổi). Chạy được cả trên trình duyệt lẫn Node (test).
 */
import JSZip from "jszip";
import { plainStyle, type DocBlock, type ParagraphStyle, type ParsedDocument } from "./model";

/* ------------------------------ XML tối giản ------------------------------ */

export type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text?: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity] ?? match;
  });
}

/** Parser XML đủ cho OOXML (không DTD/CDATA). Text node có name "#text". */
export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const tag = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(xml))) {
    if (match.index > last) {
      const text = xml.slice(last, match.index);
      if (text) stack[stack.length - 1].children.push({ name: "#text", attrs: {}, children: [], text: decodeEntities(text) });
    }
    last = tag.lastIndex;
    if (match[5] !== undefined) {
      stack[stack.length - 1].children.push({ name: "#text", attrs: {}, children: [], text: match[5] });
      continue;
    }
    if (!match[2]) continue; // khai báo <?xml ?> hoặc comment
    const [, closing, name, rawAttrs, selfClosing] = match;
    if (closing) {
      while (stack.length > 1 && stack.pop()!.name !== name);
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attr of rawAttrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[attr[1]] = decodeEntities(attr[2] ?? attr[3] ?? "");
    const node: XmlNode = { name, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  return root;
}

const child = (node: XmlNode | undefined, name: string) => node?.children.find((c) => c.name === name);
const childrenNamed = (node: XmlNode | undefined, name: string) => node?.children.filter((c) => c.name === name) ?? [];
const val = (node: XmlNode | undefined) => node?.attrs["w:val"];

function* walk(node: XmlNode): Generator<XmlNode> {
  for (const c of node.children) {
    yield c;
    yield* walk(c);
  }
}

/* ------------------------------ Đánh số tự động ------------------------------ */

type Level = { start: number; format: string; text: string };
type Numbering = {
  /** numId → abstractNumId */
  nums: Map<string, { abstractId: string; startOverrides: Map<number, number> }>;
  abstracts: Map<string, Map<number, Level>>;
};

function parseNumbering(root: XmlNode | null): Numbering {
  const numbering: Numbering = { nums: new Map(), abstracts: new Map() };
  const doc = root ? child(root, "w:numbering") : undefined;
  if (!doc) return numbering;
  for (const abstract of childrenNamed(doc, "w:abstractNum")) {
    const levels = new Map<number, Level>();
    for (const lvl of childrenNamed(abstract, "w:lvl")) {
      levels.set(Number(lvl.attrs["w:ilvl"] ?? 0), {
        start: Number(val(child(lvl, "w:start")) ?? 1),
        format: val(child(lvl, "w:numFmt")) ?? "decimal",
        text: val(child(lvl, "w:lvlText")) ?? "",
      });
    }
    numbering.abstracts.set(abstract.attrs["w:abstractNumId"], levels);
  }
  for (const num of childrenNamed(doc, "w:num")) {
    const startOverrides = new Map<number, number>();
    for (const override of childrenNamed(num, "w:lvlOverride")) {
      const start = val(child(override, "w:startOverride"));
      if (start !== undefined) startOverrides.set(Number(override.attrs["w:ilvl"] ?? 0), Number(start));
    }
    numbering.nums.set(num.attrs["w:numId"], { abstractId: val(child(num, "w:abstractNumId")) ?? "", startOverrides });
  }
  return numbering;
}

function toRoman(value: number) {
  const table: Array<[number, string]> = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let result = "";
  for (const [n, s] of table) while (value >= n) {
    result += s;
    value -= n;
  }
  return result;
}

function toLetters(value: number) {
  let result = "";
  let n = value;
  while (n > 0) {
    n -= 1;
    result = String.fromCharCode(97 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

function formatNumber(value: number, format: string) {
  switch (format) {
    case "lowerLetter":
      return toLetters(value);
    case "upperLetter":
      return toLetters(value).toUpperCase();
    case "lowerRoman":
      return toRoman(value).toLowerCase();
    case "upperRoman":
      return toRoman(value);
    case "decimalZero":
      return String(value).padStart(2, "0");
    case "none":
      return "";
    default:
      return String(value);
  }
}

/** Bộ đếm đánh số: mỗi danh sách (numId) có bộ đếm riêng; lên cấp trên thì cấp dưới đếm lại. */
class NumberingCounter {
  private counters = new Map<string, number[]>();
  constructor(private numbering: Numbering) {}

  label(numId: string, ilvl: number): string {
    const num = this.numbering.nums.get(numId);
    const levels = num ? this.numbering.abstracts.get(num.abstractId) : undefined;
    const level = levels?.get(ilvl);
    if (!num || !levels || !level) return "";
    const counts = this.counters.get(numId) ?? [];
    for (let l = 0; l < ilvl; l += 1) if (counts[l] === undefined) counts[l] = num.startOverrides.get(l) ?? levels.get(l)?.start ?? 1;
    counts[ilvl] = counts[ilvl] === undefined ? (num.startOverrides.get(ilvl) ?? level.start) : counts[ilvl] + 1;
    counts.length = ilvl + 1;
    this.counters.set(numId, counts);

    if (level.format === "bullet") return "•";
    return level.text.replace(/%(\d)/g, (_, n: string) => {
      const l = Number(n) - 1;
      return formatNumber(counts[l] ?? levels.get(l)?.start ?? 1, levels.get(l)?.format ?? "decimal");
    });
  }
}

/* --------------------------------- Đọc nội dung --------------------------------- */

type StyleInfo = { numId?: string; ilvl?: number; heading: boolean; bold: boolean; basedOn?: string };

function parseStyles(root: XmlNode | null): Map<string, StyleInfo> {
  const styles = new Map<string, StyleInfo>();
  const doc = root ? child(root, "w:styles") : undefined;
  for (const style of childrenNamed(doc, "w:style")) {
    const id = style.attrs["w:styleId"];
    const name = (val(child(style, "w:name")) ?? "").toLowerCase();
    const numPr = child(child(style, "w:pPr"), "w:numPr");
    const b = child(child(style, "w:rPr"), "w:b");
    styles.set(id, {
      numId: val(child(numPr, "w:numId")),
      ilvl: numPr ? Number(val(child(numPr, "w:ilvl")) ?? 0) : undefined,
      heading: /^(heading|title|tiêu đề)/.test(name) || /^(Heading|Title)/.test(id),
      bold: !!b && !["0", "false", "off"].includes(val(b) ?? ""),
      basedOn: val(child(style, "w:basedOn")),
    });
  }
  return styles;
}

function resolveStyle(styles: Map<string, StyleInfo>, id: string | undefined): StyleInfo | undefined {
  let current = id ? styles.get(id) : undefined;
  const merged: StyleInfo = { heading: false, bold: false };
  for (let depth = 0; current && depth < 10; depth += 1) {
    merged.numId ??= current.numId;
    merged.ilvl ??= current.ilvl;
    merged.heading ||= current.heading;
    merged.bold ||= current.bold;
    current = current.basedOn ? styles.get(current.basedOn) : undefined;
  }
  return id ? merged : undefined;
}

/** Những nhánh không thuộc nội dung "sau khi chấp nhận thay đổi". */
const SKIP = new Set(["w:del", "w:moveFrom", "mc:Fallback", "w:instrText", "w:delInstrText", "w:pPr", "w:rPr", "w:footnoteReference", "w:endnoteReference", "w:commentReference"]);

type Context = { styles: Map<string, StyleInfo>; counter: NumberingCounter; notes: Set<string> };

/** Lấy chữ của một đoạn; textbox bên trong được trả riêng thành các đoạn phía sau. */
function paragraphText(p: XmlNode, ctx: Context, extra: XmlNode[]): { text: string; allBold: boolean } {
  let text = "";
  let runs = 0;
  let boldRuns = 0;
  const visit = (node: XmlNode, inBoldRun: boolean) => {
    for (const c of node.children) {
      if (SKIP.has(c.name)) {
        if (c.name === "w:del" || c.name === "w:moveFrom") ctx.notes.add("Tài liệu có Track Changes chưa duyệt: so sánh theo nội dung sau khi chấp nhận mọi thay đổi.");
        continue;
      }
      if (c.name === "w:txbxContent") {
        extra.push(...c.children.filter((x) => x.name === "w:p" || x.name === "w:tbl"));
        continue;
      }
      if (c.name === "w:ins" || c.name === "w:moveTo") ctx.notes.add("Tài liệu có Track Changes chưa duyệt: so sánh theo nội dung sau khi chấp nhận mọi thay đổi.");
      switch (c.name) {
        case "w:r": {
          const b = child(child(c, "w:rPr"), "w:b");
          const bold = !!b && !["0", "false", "off"].includes(val(b) ?? "");
          const before = text.length;
          visit(c, bold);
          if (text.length > before && text.slice(before).trim()) {
            runs += 1;
            if (bold) boldRuns += 1;
          }
          break;
        }
        case "w:t":
          text += c.children.map((t) => t.text ?? "").join("");
          break;
        case "w:tab":
        case "w:ptab":
          text += "\t";
          break;
        case "w:br":
        case "w:cr":
          text += " ";
          break;
        case "w:noBreakHyphen":
          text += "-";
          break;
        case "w:softHyphen":
          break;
        case "w:sym": {
          const code = parseInt(c.attrs["w:char"] ?? "", 16);
          if (Number.isFinite(code)) text += code >= 0xf000 ? "•" : String.fromCodePoint(code);
          break;
        }
        default:
          visit(c, inBoldRun);
      }
    }
  };
  visit(p, false);
  return { text, allBold: runs > 0 && boldRuns === runs };
}

function readParagraph(p: XmlNode, ctx: Context, out: DocBlock[]) {
  const pPr = child(p, "w:pPr");
  const styleId = val(child(pPr, "w:pStyle"));
  const style = resolveStyle(ctx.styles, styleId);
  const numPr = child(pPr, "w:numPr");
  const numId = numPr ? val(child(numPr, "w:numId")) : style?.numId;
  const ilvl = numPr ? Number(val(child(numPr, "w:ilvl")) ?? style?.ilvl ?? 0) : (style?.ilvl ?? 0);

  const extra: XmlNode[] = [];
  const { text, allBold } = paragraphText(p, ctx, extra);
  const label = numId && numId !== "0" ? ctx.counter.label(numId, ilvl) : "";
  const full = `${label ? `${label} ` : ""}${text}`.trim();

  const jc = val(child(pPr, "w:jc"));
  const align: ParagraphStyle["align"] = jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : jc === "both" || jc === "distribute" ? "justify" : "left";
  if (full) {
    out.push({
      kind: "paragraph",
      text: full,
      style: { ...plainStyle(), align, bold: allBold || !!style?.bold, heading: !!style?.heading || !!child(pPr, "w:outlineLvl") },
    });
  }
  for (const node of extra) readBlock(node, ctx, out);
}

function cellText(tc: XmlNode, ctx: Context): string {
  const parts: DocBlock[] = [];
  for (const c of tc.children) readBlock(c, ctx, parts);
  return parts.map((b) => (b.kind === "paragraph" ? b.text : b.rows.map((r) => r.join(" ")).join("\n"))).join("\n");
}

function readTable(tbl: XmlNode, ctx: Context, out: DocBlock[]) {
  const rows: string[][] = [];
  for (const tr of childrenNamed(tbl, "w:tr")) {
    const cells: string[] = [];
    for (const tc of tr.children.flatMap((c) => (c.name === "w:sdt" ? childrenNamed(child(c, "w:sdtContent"), "w:tc") : c.name === "w:tc" ? [c] : []))) {
      const vMerge = child(child(tc, "w:tcPr"), "w:vMerge");
      // Ô bị gộp dọc (tiếp nối ô phía trên) không có nội dung riêng.
      cells.push(vMerge && val(vMerge) !== "restart" ? "" : cellText(tc, ctx));
    }
    if (cells.length) rows.push(cells);
  }
  if (rows.length) out.push({ kind: "table", rows });
}

function readBlock(node: XmlNode, ctx: Context, out: DocBlock[]) {
  switch (node.name) {
    case "w:p":
      readParagraph(node, ctx, out);
      break;
    case "w:tbl":
      readTable(node, ctx, out);
      break;
    case "w:sdt":
      for (const c of child(node, "w:sdtContent")?.children ?? []) readBlock(c, ctx, out);
      break;
    case "w:customXml":
    case "w:ins":
    case "w:moveTo":
      for (const c of node.children) readBlock(c, ctx, out);
      break;
    default:
      break;
  }
}

export async function readDocx(data: ArrayBuffer | Uint8Array, name: string): Promise<ParsedDocument> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error(`"${name}" không phải file DOCX hợp lệ (file .doc cũ hoặc file có mật khẩu: hãy mở bằng Word và lưu lại dạng .docx).`);
  }
  const read = async (path: string) => {
    const file = zip.file(path);
    return file ? parseXml(await file.async("string")) : null;
  };
  const document = await read("word/document.xml");
  const body = child(child(document ?? undefined, "w:document"), "w:body");
  if (!body) throw new Error(`"${name}" không có nội dung Word (thiếu word/document.xml).`);

  const ctx: Context = {
    styles: parseStyles(await read("word/styles.xml")),
    counter: new NumberingCounter(parseNumbering(await read("word/numbering.xml"))),
    notes: new Set(),
  };
  const blocks: DocBlock[] = [];
  for (const node of body.children) readBlock(node, ctx, blocks);
  // Phòng khi có nội dung lạ không nằm trực tiếp trong body (rất hiếm).
  if (blocks.length === 0) for (const node of walk(body)) if (node.name === "w:p") readParagraph(node, ctx, blocks);

  return { name, format: "docx", blocks, notes: [...ctx.notes] };
}
