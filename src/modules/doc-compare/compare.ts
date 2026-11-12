/**
 * So sánh 2 tài liệu:
 * 1. Ghép đoạn: diff Myers trên khoá từng đoạn; vùng khác nhau được ghép đoạn ↔ đoạn theo độ giống
 *    (quy hoạch động, cho phép 1 đoạn tách thành 2 / 2 đoạn gộp thành 1), đoạn chuyển chỗ được nhận ra riêng.
 * 2. Trong đoạn bị sửa: diff từng từ, gom thành các thay đổi dễ đọc.
 * 3. Bảng: ghép hàng rồi so từng ô.
 * 4. Mỗi thay đổi được gắn vị trí (Điều/khoản), mức độ và loại (tiền, ngày, tỷ lệ, nghĩa vụ…).
 */
import type { DocBlock, ParagraphStyle, ParsedDocument } from "./model";
import { diffKeys, type DiffOp } from "./myers";
import { DEFAULT_OPTIONS, levenshtein, similarity, stripDiacritics, tokenize, type CompareOptions, type Token } from "./text";

export type Severity = "major" | "normal" | "minor";
export type ChangeKind = "insert" | "delete" | "replace" | "move";
export type Category = "money" | "date" | "percent" | "duration" | "number" | "obligation" | "party";

export type Change = {
  id: number;
  kind: ChangeKind;
  before: string;
  after: string;
  /** Vài từ đứng trước/sau chỗ thay đổi, giúp đọc danh sách dễ hiểu */
  contextBefore: string;
  contextAfter: string;
  location: string;
  severity: Severity;
  categories: Category[];
  rowId: number;
};

export type Segment = { text: string; op: "equal" | "delete" | "insert"; changeId?: number; paragraphStart?: boolean };

export type TableRowDiff = {
  kind: "equal" | "modified" | "inserted" | "deleted";
  cells: Array<{ left: Segment[] | null; right: Segment[] | null; unified: Segment[]; changed: boolean }>;
};

export type RowKind = "equal" | "modified" | "inserted" | "deleted" | "moved-from" | "moved-to";

export type ParagraphRow = {
  id: number;
  blockKind: "paragraph";
  kind: RowKind;
  left: Segment[] | null;
  right: Segment[] | null;
  /** Một dòng gộp theo đúng thứ tự: giữ nguyên, xoá, thêm (xem kiểu Track Changes) */
  unified: Segment[];
  leftStyle?: ParagraphStyle;
  rightStyle?: ParagraphStyle;
  location: string;
  changeIds: number[];
  /** Dòng tương ứng ở vị trí cũ/mới của đoạn chuyển chỗ */
  moveRef?: number;
};

export type TableRow = {
  id: number;
  blockKind: "table";
  kind: Exclude<RowKind, "moved-from" | "moved-to">;
  rows: TableRowDiff[];
  location: string;
  changeIds: number[];
};

export type Row = ParagraphRow | TableRow;

export type CompareResult = {
  rows: Row[];
  changes: Change[];
  stats: { insert: number; delete: number; replace: number; move: number; major: number; normal: number; minor: number };
  original: { name: string; format: string; notes: string[]; blocks: number };
  revised: { name: string; format: string; notes: string[]; blocks: number };
  options: CompareOptions;
};

/* ------------------------------- Vị trí (Điều/khoản) ------------------------------- */

const ROMAN = /^[IVXLCDM]+$/i;

/** Nhãn vị trí cho từng khối: "Chương II › Điều 5 › 5.2", hoặc "Đoạn 12" nếu tài liệu không chia điều. */
export function computeLocations(blocks: DocBlock[]): string[] {
  let chapter = "";
  let article = "";
  let sub = "";
  let paragraphNo = 0;
  let tableNo = 0;
  return blocks.map((block) => {
    if (block.kind === "table") {
      tableNo += 1;
      return [chapter, article, sub, `Bảng ${tableNo}`].filter(Boolean).join(" › ");
    }
    paragraphNo += 1;
    const text = block.text.trim();
    let m: RegExpMatchArray | null;
    if ((m = text.match(/^(chương|phần|mục|phụ lục)\s+([0-9]+|[IVXLCDM]+|[A-Z])\b/i))) {
      chapter = `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${ROMAN.test(m[2]) ? m[2].toUpperCase() : m[2]}`;
      article = "";
      sub = "";
    } else if ((m = text.match(/^(điều|article|clause)\s+(\d+[a-z]?)\b/i))) {
      article = `${/^đ/i.test(m[1]) ? "Điều" : "Điều"} ${m[2]}`;
      sub = "";
    } else if ((m = text.match(/^(\d+(?:\.\d+)+)[.)]?\s/))) {
      sub = m[1];
    } else if ((m = text.match(/^(\d+|[IVXLC]+)[.)]\s+(.*)$/)) && isHeadingLike(m[2], block.style)) {
      article = `Mục ${m[1]}`;
      sub = "";
    }
    const label = [chapter, article, sub].filter(Boolean).join(" › ");
    return label || `Đoạn ${paragraphNo}`;
  });
}

function isHeadingLike(text: string, style: ParagraphStyle) {
  if (style.heading || style.bold) return true;
  const letters = text.replace(/[^\p{L}]/gu, "");
  return letters.length >= 3 && letters === letters.toLocaleUpperCase("vi");
}

/* --------------------------------- Mức độ --------------------------------- */

const OBLIGATION_WORDS = [
  "không", "chưa", "được", "phải", "cấm", "bắt buộc", "có thể", "chịu", "miễn", "bồi thường", "phạt", "tối đa", "tối thiểu",
  "trước", "sau", "trong vòng", "không quá", "ít nhất", "chậm nhất", "đơn phương", "chấm dứt", "hủy", "huỷ", "hoàn", "cọc",
  "thanh toán", "lãi", "trách nhiệm", "nghĩa vụ", "quyền", "gia hạn", "bảo hành", "thời hạn",
];

const hasWord = (text: string, word: string) => new RegExp(`(^|[^\\p{L}])${word.replace(/\s+/g, "\\s+")}($|[^\\p{L}])`, "iu").test(text);

export function classify(before: string, after: string, wholeBlock: boolean): { severity: Severity; categories: Category[] } {
  const changed = `${before} ${after}`;
  const categories = new Set<Category>();
  const numbers = (s: string) => (s.match(/\d[\d.,/:-]*/g) ?? []).join("|");
  const numericChange = numbers(before) !== numbers(after);
  if (/\d/.test(changed)) {
    if (/\d{1,3}(?:[.,]\d{3})+|\d+\s*(?:đ|đồng|vnđ|vnd|usd|\$|triệu|tỷ|tỉ|nghìn|ngàn)(?![\p{L}])/iu.test(changed)) categories.add("money");
    if (/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|ngày\s+\d{1,2}\s+tháng|tháng\s+\d{1,2}\s+năm/iu.test(changed)) categories.add("date");
    if (/\d\s*%|phần trăm/iu.test(changed)) categories.add("percent");
    if (/\d+\s*(?:ngày|tháng|năm|giờ|tuần|phút)(?![\p{L}])/iu.test(changed)) categories.add("duration");
    if (categories.size === 0 && numericChange) categories.add("number");
  } else if (/phần trăm/iu.test(changed)) categories.add("percent");
  if (/bên\s+[abcđ](?![\p{L}])|bên\s+(?:thuê|cho thuê|mua|bán|nhận|giao)/iu.test(changed)) categories.add("party");
  // Tên người / công ty (hợp đồng Việt Nam thường viết hoa toàn bộ): ≥ 2 từ viết hoa liền nhau.
  const upperWords = (s: string) => s.split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w) && w.replace(/[^\p{L}]/gu, "") === w.replace(/[^\p{L}]/gu, "").toLocaleUpperCase("vi")).length;
  if (upperWords(before) >= 2 || upperWords(after) >= 2) categories.add("party");
  if (OBLIGATION_WORDS.some((word) => hasWord(changed, word))) categories.add("obligation");

  const words = changed.trim().split(/\s+/).filter(Boolean).length;
  if (numericChange || categories.has("party") || categories.has("obligation") || categories.has("percent") || (wholeBlock && words >= 5)) {
    return { severity: "major", categories: [...categories] };
  }

  // Chỉ khác dấu tiếng Việt, hoa/thường, dấu câu, hoặc lỗi gõ 1–2 ký tự → thay đổi nhỏ.
  const loose = (s: string) => stripDiacritics(s).toLocaleLowerCase("vi").replace(/[\p{P}\s]/gu, "");
  const typo = !before.includes(" ") && !after.includes(" ") && before && after && levenshtein(before.toLowerCase(), after.toLowerCase()) <= 2;
  if (loose(before) === loose(after) || typo) return { severity: "minor", categories: [...categories] };
  return { severity: "normal", categories: [...categories] };
}

/* --------------------------------- So sánh --------------------------------- */

type Unit = { block: DocBlock; tokens: Token[]; key: string; location: string };

const joinText = (tokens: Token[]) => tokens.map((t) => t.text).join(" ");

class Builder {
  rows: Row[] = [];
  changes: Change[] = [];
  private nextRow = 1;
  private nextChange = 1;

  rowId() {
    return this.nextRow++;
  }

  addChange(change: Omit<Change, "id" | "severity" | "categories">, wholeBlock: boolean): number {
    const id = this.nextChange++;
    this.changes.push({ ...change, id, ...classify(change.before, change.after, wholeBlock) });
    return id;
  }

  /** Diff từng từ giữa 2 dãy token; trả về đoạn hiển thị 2 bên và các thay đổi. */
  wordDiff(a: Token[], b: Token[], rowId: number, location: string): { left: Segment[]; right: Segment[]; unified: Segment[]; changeIds: number[] } {
    const ops = diffKeys(
      a.map((t) => t.key),
      b.map((t) => t.key),
    );
    // Gom các thao tác khác nhau liền kề (cho phép xen giữa 1 từ giống nhau) thành một thay đổi.
    const groups: Array<{ from: number; to: number }> = [];
    ops.forEach((op, index) => {
      if (op.op === "equal") return;
      const last = groups[groups.length - 1];
      const gap = last ? ops.slice(last.to + 1, index) : [];
      if (last && gap.length === 1 && gap[0].a1 - gap[0].a0 === 1) last.to = index;
      else if (last && last.to === index - 1) last.to = index;
      else groups.push({ from: index, to: index });
    });

    const changeOf = new Map<number, number>();
    const changeIds: number[] = [];
    for (const group of groups) {
      const slice = ops.slice(group.from, group.to + 1);
      const before = slice.flatMap((op) => (op.op === "insert" ? [] : a.slice(op.a0, op.a1)));
      const after = slice.flatMap((op) => (op.op === "delete" ? [] : b.slice(op.b0, op.b1)));
      const first = slice[0];
      const lastOp = slice[slice.length - 1];
      const id = this.addChange(
        {
          kind: before.length === 0 ? "insert" : after.length === 0 ? "delete" : "replace",
          before: joinText(before),
          after: joinText(after),
          contextBefore: joinText(b.slice(Math.max(0, first.b0 - 5), first.b0)),
          contextAfter: joinText(b.slice(lastOp.b1, lastOp.b1 + 5)),
          location,
          rowId,
        },
        false,
      );
      changeIds.push(id);
      for (let i = group.from; i <= group.to; i += 1) if (ops[i].op !== "equal") changeOf.set(i, id);
    }

    const left: Segment[] = [];
    const right: Segment[] = [];
    const unified: Segment[] = [];
    const emit = (list: Segment[], tokens: Token[], from: number, to: number, op: Segment["op"], changeId?: number) => {
      for (let i = from; i < to; i += 1) {
        const last = list[list.length - 1];
        const token = tokens[i];
        if (last && last.op === op && last.changeId === changeId && !token.paragraphStart) last.text += ` ${token.text}`;
        else list.push({ text: token.text, op, changeId, paragraphStart: token.paragraphStart });
      }
    };
    ops.forEach((op: DiffOp, index) => {
      const changeId = changeOf.get(index);
      if (op.op === "equal") {
        emit(left, a, op.a0, op.a1, "equal");
        emit(right, b, op.b0, op.b1, "equal");
        emit(unified, b, op.b0, op.b1, "equal");
      } else if (op.op === "delete") {
        emit(left, a, op.a0, op.a1, "delete", changeId);
        emit(unified, a, op.a0, op.a1, "delete", changeId);
      } else {
        emit(right, b, op.b0, op.b1, "insert", changeId);
        emit(unified, b, op.b0, op.b1, "insert", changeId);
      }
    });
    return { left, right, unified, changeIds };
  }
}

function styleOf(block: DocBlock): ParagraphStyle | undefined {
  return block.kind === "paragraph" ? block.style : undefined;
}

function unitsOf(doc: ParsedDocument, options: CompareOptions): Unit[] {
  const locations = computeLocations(doc.blocks);
  return doc.blocks.map((block, index) => {
    if (block.kind === "paragraph") {
      const tokens = tokenize(block.text, options);
      return { block, tokens, key: `P:${tokens.map((t) => t.key).join(" ")}`, location: locations[index] };
    }
    const tokens = block.rows.flatMap((row) => row.flatMap((cell) => tokenize(cell, options)));
    const key = `T:${block.rows.map((row) => row.map((cell) => tokenize(cell, options).map((t) => t.key).join(" ")).join("\u0001")).join("\u0002")}`;
    return { block, tokens, key, location: locations[index] };
  });
}

/** Ghép đoạn trong một vùng khác nhau bằng quy hoạch động (1↔1, 1↔nhiều, nhiều↔1). */
type Pair = { a: number[]; b: number[] };

function alignRegion(A: Unit[], B: Unit[]): Pair[] {
  const n = A.length;
  const m = B.length;
  if (n === 0) return B.map((_, j) => ({ a: [], b: [j] }));
  if (m === 0) return A.map((_, i) => ({ a: [i], b: [] }));

  const weight = (a: Token[], b: Token[], sim: number) => sim * (a.length + b.length + 2);
  const compatible = (x: Unit, y: Unit) => x.block.kind === y.block.kind;
  const threshold = (x: Unit) => (x.block.kind === "table" ? 0.3 : 0.4);

  if (n * m > 60_000) {
    // Vùng quá lớn: ghép tham lam giữ thứ tự.
    const pairs: Pair[] = [];
    let j = 0;
    for (let i = 0; i < n; i += 1) {
      let best = -1;
      let bestSim = 0;
      for (let k = j; k < Math.min(m, j + 40); k += 1) {
        if (!compatible(A[i], B[k])) continue;
        const s = similarity(A[i].tokens, B[k].tokens);
        if (s > bestSim) {
          bestSim = s;
          best = k;
        }
      }
      if (best >= 0 && bestSim >= threshold(A[i])) {
        for (; j < best; j += 1) pairs.push({ a: [], b: [j] });
        pairs.push({ a: [i], b: [best] });
        j = best + 1;
      } else pairs.push({ a: [i], b: [] });
    }
    for (; j < m; j += 1) pairs.push({ a: [], b: [j] });
    return pairs;
  }

  const score: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const move: Array<Array<[number, number]>> = Array.from({ length: n + 1 }, () => new Array<[number, number]>(m + 1).fill([0, 0]));
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      if (i === 0 && j === 0) continue;
      let best = -Infinity;
      let choice: [number, number] = [0, 0];
      const consider = (value: number, di: number, dj: number) => {
        if (value > best) {
          best = value;
          choice = [di, dj];
        }
      };
      if (i > 0) consider(score[i - 1][j], 1, 0);
      if (j > 0) consider(score[i][j - 1], 0, 1);
      if (i > 0 && j > 0 && compatible(A[i - 1], B[j - 1])) {
        const s = similarity(A[i - 1].tokens, B[j - 1].tokens);
        if (s >= threshold(A[i - 1])) consider(score[i - 1][j - 1] + weight(A[i - 1].tokens, B[j - 1].tokens, s), 1, 1);
      }
      // 1 đoạn cũ ↔ 2–4 đoạn mới (đoạn bị tách) và ngược lại (đoạn bị gộp) — hay gặp khi so DOCX với PDF.
      for (let k = 2; k <= 4; k += 1) {
        if (i > 0 && j >= k && A[i - 1].block.kind === "paragraph" && B.slice(j - k, j).every((u) => u.block.kind === "paragraph")) {
          const merged = B.slice(j - k, j).flatMap((u) => u.tokens);
          const s = similarity(A[i - 1].tokens, merged);
          if (s >= 0.75) consider(score[i - 1][j - k] + weight(A[i - 1].tokens, merged, s) + 0.5, 1, k);
        }
        if (j > 0 && i >= k && B[j - 1].block.kind === "paragraph" && A.slice(i - k, i).every((u) => u.block.kind === "paragraph")) {
          const merged = A.slice(i - k, i).flatMap((u) => u.tokens);
          const s = similarity(merged, B[j - 1].tokens);
          if (s >= 0.75) consider(score[i - k][j - 1] + weight(merged, B[j - 1].tokens, s) + 0.5, k, 1);
        }
      }
      score[i][j] = best;
      move[i][j] = choice;
    }
  }

  const pairs: Pair[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const [di, dj] = move[i][j];
    const a = Array.from({ length: di }, (_, k) => i - di + k);
    const b = Array.from({ length: dj }, (_, k) => j - dj + k);
    pairs.push({ a, b });
    i -= di;
    j -= dj;
  }
  // Đoạn vừa xoá vừa thêm liền nhau: giữ thứ tự xoá trước, thêm sau cho dễ đọc.
  return pairs.reverse();
}

function tokensWithBreaks(units: Unit[]): Token[] {
  return units.flatMap((unit, index) => unit.tokens.map((token, k) => (k === 0 && index > 0 ? { ...token, paragraphStart: true } : token)));
}

function tableDiff(builder: Builder, a: string[][], b: string[][], options: CompareOptions, rowId: number, location: string): { rows: TableRowDiff[]; changeIds: number[] } {
  const rowTokens = (rows: string[][]) => rows.map((row) => row.map((cell) => tokenize(cell, options)));
  const ta = rowTokens(a);
  const tb = rowTokens(b);
  const rowKey = (row: Token[][]) => row.map((cell) => cell.map((t) => t.key).join(" ")).join("\u0001");
  const header = (b[0] ?? a[0] ?? []).map((cell) => cell.replace(/\s+/g, " ").trim().slice(0, 30));
  const rows: TableRowDiff[] = [];
  const changeIds: number[] = [];
  const cellLabel = (r: number, c: number) => `${location}, hàng ${r + 1}, cột ${c + 1}${header[c] && r > 0 ? ` (${header[c]})` : ""}`;

  const ops = diffKeys(ta.map(rowKey), tb.map(rowKey));
  const asUnit = (row: Token[][]): Unit => ({ block: { kind: "paragraph", text: "", style: { bold: false, align: "left", heading: false } }, tokens: row.flat(), key: "", location });

  for (let k = 0; k < ops.length; k += 1) {
    const op = ops[k];
    if (op.op === "equal") {
      for (let r = 0; r < op.a1 - op.a0; r += 1) {
        rows.push({ kind: "equal", cells: a[op.a0 + r].map((cell, c) => ({ left: [{ text: cell, op: "equal" }], right: [{ text: b[op.b0 + r][c] ?? "", op: "equal" }], unified: [{ text: b[op.b0 + r][c] ?? cell, op: "equal" }], changed: false })) });
      }
      continue;
    }
    // Gom vùng khác nhau (xoá + thêm liền kề) rồi ghép hàng theo độ giống.
    let delA: number[] = [];
    let insB: number[] = [];
    while (k < ops.length && ops[k].op !== "equal") {
      if (ops[k].op === "delete") delA = [...delA, ...Array.from({ length: ops[k].a1 - ops[k].a0 }, (_, x) => ops[k].a0 + x)];
      else insB = [...insB, ...Array.from({ length: ops[k].b1 - ops[k].b0 }, (_, x) => ops[k].b0 + x)];
      k += 1;
    }
    k -= 1;
    const pairs = alignRegion(delA.map((r) => asUnit(ta[r])), insB.map((r) => asUnit(tb[r]))).map((p) => ({ a: p.a.map((x) => delA[x]), b: p.b.map((x) => insB[x]) }));
    for (const pair of pairs) {
      if (pair.a.length && pair.b.length) {
        const ra = pair.a[0];
        const rb = pair.b[0];
        const width = Math.max(ta[ra].length, tb[rb].length);
        const cells: TableRowDiff["cells"] = [];
        for (let c = 0; c < width; c += 1) {
          const ca = ta[ra][c] ?? [];
          const cb = tb[rb][c] ?? [];
          if (ca.map((t) => t.key).join(" ") === cb.map((t) => t.key).join(" ")) {
            cells.push({ left: ta[ra][c] ? [{ text: a[ra][c], op: "equal" }] : null, right: tb[rb][c] ? [{ text: b[rb][c], op: "equal" }] : null, unified: [{ text: tb[rb][c] ? b[rb][c] : a[ra][c], op: "equal" }], changed: false });
          } else {
            const diff = builder.wordDiff(ca, cb, rowId, cellLabel(rb, c));
            changeIds.push(...diff.changeIds);
            cells.push({ left: ta[ra][c] ? diff.left : null, right: tb[rb][c] ? diff.right : null, unified: diff.unified, changed: true });
          }
        }
        rows.push({ kind: "modified", cells });
      } else if (pair.a.length) {
        const r = pair.a[0];
        const text = a[r].filter(Boolean).join(" | ");
        if (text.trim()) changeIds.push(builder.addChange({ kind: "delete", before: text, after: "", contextBefore: "", contextAfter: "", location: `${location}, hàng ${r + 1}`, rowId }, true));
        rows.push({ kind: "deleted", cells: a[r].map((cell) => ({ left: [{ text: cell, op: "delete", changeId: changeIds[changeIds.length - 1] }], right: null, unified: [{ text: cell, op: "delete", changeId: changeIds[changeIds.length - 1] }], changed: true })) });
      } else {
        const r = pair.b[0];
        const text = b[r].filter(Boolean).join(" | ");
        if (text.trim()) changeIds.push(builder.addChange({ kind: "insert", before: "", after: text, contextBefore: "", contextAfter: "", location: `${location}, hàng ${r + 1}`, rowId }, true));
        rows.push({ kind: "inserted", cells: b[r].map((cell) => ({ left: null, right: [{ text: cell, op: "insert", changeId: changeIds[changeIds.length - 1] }], unified: [{ text: cell, op: "insert", changeId: changeIds[changeIds.length - 1] }], changed: true })) });
      }
    }
  }
  return { rows, changeIds };
}

/** Dòng chỉ chứa số trang ("3", "Trang 2/8", "Page 3 of 9") — hay lẫn vào thân văn bản khi DOCX được chuyển từ PDF. */
const PAGE_NUMBER_LINE = /^[-–\s]*(?:trang|page|tr\.)?\s*\d{1,4}(?:\s*(?:\/|of|trên)\s*\d{1,4})?[-–\s]*$/i;

function withoutPageNumbers(doc: ParsedDocument): ParsedDocument {
  const blocks = doc.blocks.filter((block) => !(block.kind === "paragraph" && PAGE_NUMBER_LINE.test(block.text.trim())));
  const removed = doc.blocks.length - blocks.length;
  return removed > 0 ? { ...doc, blocks, notes: [...doc.notes, `Đã bỏ qua ${removed} dòng chỉ chứa số trang.`] } : doc;
}

export function compareDocuments(originalInput: ParsedDocument, revisedInput: ParsedDocument, options: CompareOptions = DEFAULT_OPTIONS): CompareResult {
  const original = withoutPageNumbers(originalInput);
  const revised = withoutPageNumbers(revisedInput);
  const A = unitsOf(original, options);
  const B = unitsOf(revised, options);
  const builder = new Builder();

  // 1. Ghép khối: giống hệt → equal; vùng khác nhau → ghép theo độ giống.
  type Planned = { kind: "equal" | "pair" | "deleted" | "inserted"; a: number[]; b: number[] };
  const plan: Planned[] = [];
  const ops = diffKeys(A.map((u) => u.key), B.map((u) => u.key));
  for (let k = 0; k < ops.length; k += 1) {
    const op = ops[k];
    if (op.op === "equal") {
      for (let x = 0; x < op.a1 - op.a0; x += 1) plan.push({ kind: "equal", a: [op.a0 + x], b: [op.b0 + x] });
      continue;
    }
    const delA: number[] = [];
    const insB: number[] = [];
    while (k < ops.length && ops[k].op !== "equal") {
      for (let x = ops[k].a0; x < ops[k].a1; x += 1) delA.push(x);
      for (let x = ops[k].b0; x < ops[k].b1; x += 1) insB.push(x);
      k += 1;
    }
    k -= 1;
    for (const pair of alignRegion(delA.map((i) => A[i]), insB.map((j) => B[j]))) {
      const a = pair.a.map((x) => delA[x]);
      const b = pair.b.map((x) => insB[x]);
      plan.push({ kind: a.length && b.length ? "pair" : a.length ? "deleted" : "inserted", a, b });
    }
  }

  // 2. Đoạn chuyển chỗ: đoạn bị xoá ở một nơi và xuất hiện (gần như nguyên vẹn) ở nơi khác.
  const moved = new Map<number, number>(); // index trong plan: deleted → inserted
  const deletedPlans = plan.map((p, i) => [p, i] as const).filter(([p]) => p.kind === "deleted" && p.a.length === 1 && A[p.a[0]].block.kind === "paragraph" && A[p.a[0]].tokens.length >= 5);
  const insertedPlans = plan.map((p, i) => [p, i] as const).filter(([p]) => p.kind === "inserted" && p.b.length === 1 && B[p.b[0]].block.kind === "paragraph" && B[p.b[0]].tokens.length >= 5);
  const usedInserted = new Set<number>();
  for (const [dp, di] of deletedPlans) {
    let best = -1;
    let bestSim = 0;
    for (const [ip, ii] of insertedPlans) {
      if (usedInserted.has(ii)) continue;
      const s = similarity(A[dp.a[0]].tokens, B[ip.b[0]].tokens);
      if (s > bestSim) {
        bestSim = s;
        best = ii;
      }
    }
    if (best >= 0 && bestSim >= 0.85) {
      moved.set(di, best);
      usedInserted.add(best);
    }
  }
  const moveTarget = new Map<number, number>([...moved].map(([d, i]) => [i, d]));

  // 3. Tạo các dòng hiển thị.
  const planRow = new Map<number, number>();
  plan.forEach((p, index) => planRow.set(index, builder.rowId()));

  plan.forEach((p, index) => {
    const id = planRow.get(index)!;
    if (p.kind === "equal") {
      const a = A[p.a[0]];
      const b = B[p.b[0]];
      if (a.block.kind === "table" && b.block.kind === "table") {
        builder.rows.push({
          id,
          blockKind: "table",
          kind: "equal",
          location: b.location,
          changeIds: [],
          rows: b.block.rows.map((row, r) => ({ kind: "equal", cells: row.map((cell, c) => ({ left: [{ text: (a.block as { rows: string[][] }).rows[r]?.[c] ?? "", op: "equal" }], right: [{ text: cell, op: "equal" }], unified: [{ text: cell, op: "equal" }], changed: false })) })),
        });
      } else {
        builder.rows.push({ id, blockKind: "paragraph", kind: "equal", left: [{ text: joinText(a.tokens), op: "equal" }], right: [{ text: joinText(b.tokens), op: "equal" }], unified: [{ text: joinText(b.tokens), op: "equal" }], leftStyle: styleOf(a.block), rightStyle: styleOf(b.block), location: b.location, changeIds: [] });
      }
      return;
    }

    if (p.kind === "pair") {
      const a = p.a.map((i) => A[i]);
      const b = p.b.map((j) => B[j]);
      const location = b[0].location;
      if (a[0].block.kind === "table" && b[0].block.kind === "table") {
        const diff = tableDiff(builder, a[0].block.rows, b[0].block.rows, options, id, location);
        builder.rows.push({ id, blockKind: "table", kind: diff.changeIds.length ? "modified" : "equal", rows: diff.rows, location, changeIds: diff.changeIds });
      } else {
        const diff = builder.wordDiff(tokensWithBreaks(a), tokensWithBreaks(b), id, location);
        builder.rows.push({ id, blockKind: "paragraph", kind: diff.changeIds.length ? "modified" : "equal", left: diff.left, right: diff.right, unified: diff.unified, leftStyle: styleOf(a[0].block), rightStyle: styleOf(b[0].block), location, changeIds: diff.changeIds });
      }
      return;
    }

    if (p.kind === "deleted") {
      const a = A[p.a[0]];
      const target = moved.get(index);
      if (target !== undefined) {
        const to = B[plan[target].b[0]];
        const changeId = builder.addChange({ kind: "move", before: joinText(a.tokens), after: joinText(to.tokens), contextBefore: "", contextAfter: "", location: `${a.location} → ${to.location}`, rowId: planRow.get(target)! }, false);
        builder.rows.push({ id, blockKind: "paragraph", kind: "moved-from", left: [{ text: joinText(a.tokens), op: "delete", changeId }], right: null, unified: [{ text: joinText(a.tokens), op: "delete", changeId }], leftStyle: styleOf(a.block), location: a.location, changeIds: [changeId], moveRef: planRow.get(target) });
        return;
      }
      if (a.block.kind === "table") {
        const text = a.block.rows.map((row) => row.join(" | ")).join(" / ");
        const changeId = builder.addChange({ kind: "delete", before: text, after: "", contextBefore: "", contextAfter: "", location: a.location, rowId: id }, true);
        builder.rows.push({ id, blockKind: "table", kind: "deleted", location: a.location, changeIds: [changeId], rows: a.block.rows.map((row) => ({ kind: "deleted", cells: row.map((cell) => ({ left: [{ text: cell, op: "delete", changeId }], right: null, unified: [{ text: cell, op: "delete", changeId }], changed: true })) })) });
      } else {
        const changeId = builder.addChange({ kind: "delete", before: joinText(a.tokens), after: "", contextBefore: "", contextAfter: "", location: a.location, rowId: id }, true);
        builder.rows.push({ id, blockKind: "paragraph", kind: "deleted", left: [{ text: joinText(a.tokens), op: "delete", changeId }], right: null, unified: [{ text: joinText(a.tokens), op: "delete", changeId }], leftStyle: styleOf(a.block), location: a.location, changeIds: [changeId] });
      }
      return;
    }

    // inserted
    const b = B[p.b[0]];
    const source = moveTarget.get(index);
    if (source !== undefined) {
      const from = A[plan[source].a[0]];
      // Đoạn chuyển tới đây: nếu có sửa thêm thì hiện chi tiết từng từ.
      const diff = builder.wordDiff(from.tokens, b.tokens, id, b.location);
      builder.rows.push({ id, blockKind: "paragraph", kind: "moved-to", left: null, right: diff.right, unified: diff.unified, rightStyle: styleOf(b.block), location: b.location, changeIds: diff.changeIds, moveRef: planRow.get(source) });
      return;
    }
    if (b.block.kind === "table") {
      const text = b.block.rows.map((row) => row.join(" | ")).join(" / ");
      const changeId = builder.addChange({ kind: "insert", before: "", after: text, contextBefore: "", contextAfter: "", location: b.location, rowId: id }, true);
      builder.rows.push({ id, blockKind: "table", kind: "inserted", location: b.location, changeIds: [changeId], rows: b.block.rows.map((row) => ({ kind: "inserted", cells: row.map((cell) => ({ left: null, right: [{ text: cell, op: "insert", changeId }], unified: [{ text: cell, op: "insert", changeId }], changed: true })) })) });
    } else {
      const changeId = builder.addChange({ kind: "insert", before: "", after: joinText(b.tokens), contextBefore: "", contextAfter: "", location: b.location, rowId: id }, true);
      builder.rows.push({ id, blockKind: "paragraph", kind: "inserted", left: null, right: [{ text: joinText(b.tokens), op: "insert", changeId }], unified: [{ text: joinText(b.tokens), op: "insert", changeId }], rightStyle: styleOf(b.block), location: b.location, changeIds: [changeId] });
    }
  });

  // Gắn thay đổi của đoạn chuyển chỗ vào dòng đích (để bấm vào là nhảy tới chỗ mới).
  for (const row of builder.rows) {
    if (row.blockKind === "paragraph" && row.kind === "moved-from") {
      const change = builder.changes.find((c) => c.id === row.changeIds[0]);
      if (change && row.moveRef) change.rowId = row.moveRef;
    }
  }
  builder.changes.sort((x, y) => x.rowId - y.rowId || x.id - y.id);

  const count = (predicate: (c: Change) => boolean) => builder.changes.filter(predicate).length;
  return {
    rows: builder.rows,
    changes: builder.changes,
    stats: {
      insert: count((c) => c.kind === "insert"),
      delete: count((c) => c.kind === "delete"),
      replace: count((c) => c.kind === "replace"),
      move: count((c) => c.kind === "move"),
      major: count((c) => c.severity === "major"),
      normal: count((c) => c.severity === "normal"),
      minor: count((c) => c.severity === "minor"),
    },
    original: { name: original.name, format: original.format, notes: original.notes, blocks: original.blocks.length },
    revised: { name: revised.name, format: revised.format, notes: revised.notes, blocks: revised.blocks.length },
    options,
  };
}
