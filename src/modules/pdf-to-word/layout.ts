/**
 * Dựng bố cục Word từ các mẩu chữ đã định vị của một trang PDF:
 * mẩu chữ → dòng → đoạn văn (canh lề, thụt lề, khoảng cách dòng), vùng nhiều cột, ô bảng;
 * rồi tính khoảng cách giữa các khối để mọi thứ nằm đúng vị trí dọc như trong PDF.
 */
import type { BlockModel, CellModel, MeasureText, PageInput, PageModel, ParagraphModel, RunModel, TabStopModel, TableGrid, TableModel, TextSpan } from "./model";

/** Tỷ lệ phần dưới chân chữ so với cỡ chữ — Word đặt chân chữ cách đáy dòng khoảng này. */
const DESCENT = 0.22;
/** Lề trái/phải bên trong ô bảng (pt) */
export const CELL_PADDING = 1.5;

type Chunk = { spans: TextSpan[]; left: number; right: number };
export type Line = {
  spans: TextSpan[];
  chunks: Chunk[];
  baseline: number;
  size: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type LayoutOptions = {
  measure?: MeasureText;
  /** Giữ đúng chỗ xuống dòng của PDF (ngắt dòng mềm) thay vì để Word tự xuống dòng */
  keepLineBreaks?: boolean;
  /** Lề chung của cả tài liệu (pt) — trang ít chữ (trang ký tên…) vẫn dùng cùng lề với các trang khác */
  documentMargins?: { left: number; right: number };
};

/** Lề trái/phải theo nội dung của trang (null nếu trang quá ít chữ để tin cậy). */
export function contentMargins(input: PageInput): { left: number; right: number } | null {
  const spans = input.spans.filter((span) => span.text.trim());
  if (spans.length < 8) return null;
  const left = Math.min(...spans.map((span) => span.x), ...input.tables.map((table) => table.xs[0]));
  const right = Math.max(...spans.map((span) => span.x + span.width), ...input.tables.map((table) => table.xs[table.xs.length - 1]));
  return { left: Math.max(0, left), right: Math.max(0, input.width - right) };
}

/** Lề chung = trung vị lề các trang (bỏ trang quá ít chữ). */
export function documentMargins(inputs: PageInput[]): { left: number; right: number } | undefined {
  const margins = inputs.map(contentMargins).filter((m): m is { left: number; right: number } => m !== null);
  if (margins.length === 0) return undefined;
  return { left: median(margins.map((m) => m.left)), right: median(margins.map((m) => m.right)) };
}

const median = (values: number[]) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const BULLET = /^\s*([•●○◦▪▫■□◆◇►▶➢✓✔\-–—*·]|\(?\d{1,3}[.)]|\(?[a-zđ][.)]|[IVXLC]{1,5}\.)\s/i;

/* ------------------------------- Mẩu chữ ------------------------------- */

/** Bỏ mẩu chữ rỗng và mẩu bị vẽ chồng 2 lần (cách PDF giả chữ đậm) — bản còn lại được đánh dấu đậm. */
export function dedupeSpans(spans: TextSpan[]): TextSpan[] {
  const result: TextSpan[] = [];
  const sorted = spans.filter((span) => span.text.trim().length > 0).sort((a, b) => a.baseline - b.baseline || a.x - b.x);
  for (const span of sorted) {
    const twin = result.find((other) => other.text === span.text && Math.abs(other.x - span.x) < 1.5 && Math.abs(other.baseline - span.baseline) < 1);
    if (twin) {
      twin.font = { ...twin.font, bold: true };
      continue;
    }
    result.push({ ...span });
  }
  return result;
}

/**
 * Gom các màu chữ gần giống nhau (sai lệch do khử răng cưa khi lấy mẫu) về màu dùng nhiều nhất.
 */
export function harmonizeColors(spans: TextSpan[]): TextSpan[] {
  const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const weight = new Map<string, number>();
  for (const span of spans) weight.set(span.color, (weight.get(span.color) ?? 0) + span.text.length);
  const palette: string[] = [];
  const mapping = new Map<string, string>();
  for (const [color] of [...weight.entries()].sort((a, b) => b[1] - a[1])) {
    const [r, g, b] = rgb(color);
    const near = palette.find((p) => {
      const [pr, pg, pb] = rgb(p);
      return Math.max(Math.abs(r - pr), Math.abs(g - pg), Math.abs(b - pb)) <= 28;
    });
    if (near) mapping.set(color, near);
    else {
      palette.push(color);
      mapping.set(color, color);
    }
  }
  return spans.map((span) => ({ ...span, color: mapping.get(span.color) ?? span.color }));
}

/* --------------------------------- Dòng -------------------------------- */

/**
 * Toạ độ x mà nhiều dòng cùng bắt đầu một mẩu chữ (cột của biểu mẫu: "Chức vụ:", "Mã số thuế:"…).
 * Chữ bắt đầu ở các cột này được giữ đúng chỗ bằng tab thay vì dấu cách.
 */
export function findAnchors(lines: Array<{ spans: TextSpan[] }>): number[] {
  const starts: number[] = [];
  for (const line of lines) {
    const xs = new Set(line.spans.slice(1).map((span) => Math.round(span.x)));
    starts.push(...xs);
  }
  const counts = new Map<number, number>();
  for (const x of starts) for (const k of [x - 1, x, x + 1]) counts.set(k, (counts.get(k) ?? 0) + (k === x ? 1 : 0.5));
  return [...new Set(starts)].filter((x) => (counts.get(x) ?? 0) >= 2);
}

function finalizeLine(spans: TextSpan[], anchors: number[] = []): Line {
  const sorted = [...spans].sort((a, b) => a.x - b.x);
  // Cỡ chữ chủ đạo = cỡ của phần chữ dài nhất; chân dòng theo các mẩu cùng cỡ đó.
  const weights = new Map<number, number>();
  for (const span of sorted) weights.set(Math.round(span.size * 2) / 2, (weights.get(Math.round(span.size * 2) / 2) ?? 0) + span.text.length);
  const size = [...weights.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const baseline = median(sorted.filter((span) => span.size >= size * 0.85).map((span) => span.baseline));
  const maxSize = Math.max(...sorted.map((span) => span.size));

  const chunkGap = Math.max(1.1 * size, 8);
  const chunks: Chunk[] = [];
  for (const span of sorted) {
    const last = chunks[chunks.length - 1];
    const gap = last ? span.x - last.right : 0;
    const anchored = gap > 0.4 * size && anchors.some((x) => Math.abs(x - span.x) <= 1.5);
    if (last && gap <= chunkGap && !anchored) {
      last.spans.push(span);
      last.right = Math.max(last.right, span.x + span.width);
    } else {
      chunks.push({ spans: [span], left: span.x, right: span.x + span.width });
    }
  }

  return {
    spans: sorted,
    chunks,
    baseline,
    size,
    left: chunks[0].left,
    right: Math.max(...chunks.map((chunk) => chunk.right)),
    top: baseline - maxSize * 0.8,
    bottom: baseline + maxSize * DESCENT,
  };
}

export function groupLines(spans: TextSpan[], anchors?: number[]): Line[] {
  const sorted = [...spans].sort((a, b) => a.baseline - b.baseline || a.x - b.x);
  const open: Array<{ spans: TextSpan[]; baseline: number; size: number }> = [];
  for (const span of sorted) {
    let target: (typeof open)[number] | null = null;
    for (let k = open.length - 1; k >= Math.max(0, open.length - 4); k -= 1) {
      const line = open[k];
      const tolerance = 0.45 * Math.max(line.size, span.size);
      const collides = line.spans.some((other) => Math.min(other.x + other.width, span.x + span.width) - Math.max(other.x, span.x) > 0.5 * Math.min(other.width, span.width));
      if (Math.abs(line.baseline - span.baseline) <= tolerance && !collides) {
        target = line;
        break;
      }
    }
    if (target) {
      target.spans.push(span);
      if (span.size > target.size * 1.1) {
        target.size = span.size;
        target.baseline = span.baseline;
      }
    } else {
      open.push({ spans: [span], baseline: span.baseline, size: span.size });
    }
  }
  const pageAnchors = anchors ?? findAnchors(open);
  return open.map((line) => finalizeLine(line.spans, pageAnchors)).sort((a, b) => a.baseline - b.baseline);
}

/* ---------------------------------- Run --------------------------------- */

function spanScript(span: TextSpan, line: Line): "super" | "sub" | null {
  if (span.size >= line.size * 0.85) return null;
  if (span.baseline < line.baseline - 0.15 * line.size) return "super";
  if (span.baseline > line.baseline + 0.1 * line.size) return "sub";
  return null;
}

function pushText(runs: RunModel[], span: TextSpan, text: string, line: Line) {
  const script = spanScript(span, line);
  const size = script ? line.size : Math.round(span.size * 2) / 2;
  const run: RunModel = {
    kind: "text",
    text,
    font: span.font.family,
    size,
    bold: span.font.bold,
    italic: span.font.italic,
    color: span.color,
    underline: !!span.underline,
    strike: !!span.strike,
    script,
    spacing: 0,
  };
  const last = runs[runs.length - 1];
  if (
    last?.kind === "text" &&
    last.font === run.font &&
    last.size === run.size &&
    last.bold === run.bold &&
    last.italic === run.italic &&
    last.color === run.color &&
    last.underline === run.underline &&
    last.strike === run.strike &&
    last.script === run.script
  ) {
    last.text += text;
  } else {
    runs.push(run);
  }
}

function appendSpace(runs: RunModel[]) {
  const last = runs[runs.length - 1];
  if (last?.kind === "text" && !/\s$/.test(last.text)) last.text += " ";
}

function chunkRuns(chunk: Chunk, line: Line, runs: RunModel[]) {
  let previous: TextSpan | null = null;
  for (const span of chunk.spans) {
    let text = span.text.normalize("NFC");
    if (previous) {
      const gap = span.x - (previous.x + previous.width);
      if (gap > 0.12 * Math.min(span.size, previous.size) && !/\s$/.test(previous.text) && !/^\s/.test(text)) text = ` ${text}`;
    }
    pushText(runs, span, text, line);
    previous = span;
  }
}

/* ------------------------------- Đoạn văn ------------------------------- */

function canJoin(group: Line[], line: Line, colLeft: number, colRight: number) {
  const prev = group[group.length - 1];
  if (prev.chunks.length > 1 || line.chunks.length > 1) return false;
  if (Math.abs(line.size - prev.size) > 0.15 * prev.size) return false;
  if (BULLET.test(line.spans.map((s) => s.text).join(""))) return false;

  const gap = line.baseline - prev.baseline;
  if (gap <= 0.5 * prev.size) return false;
  const spacing = group.length >= 2 ? group[1].baseline - group[0].baseline : null;
  if (spacing !== null ? Math.abs(gap - spacing) > 0.2 * prev.size : gap > 1.8 * prev.size) return false;

  // Dòng trước phải chạy gần hết chiều ngang — dấu hiệu chữ tự xuống dòng chứ không phải hết đoạn.
  const width = colRight - colLeft;
  const groupRight = Math.max(...group.map((l) => l.right));
  const reach = group.length >= 2 ? groupRight : colRight;
  if (prev.right < reach - Math.max(4 * prev.size, 0.15 * width)) return false;

  if (group.length >= 2) return Math.abs(line.left - group[1].left) <= 2.5;
  const shift = line.left - prev.left;
  const prevIsBullet = BULLET.test(prev.spans.map((s) => s.text).join(""));
  if (shift > 2.5 && !prevIsBullet) return false; // dòng 2 thụt vào hơn dòng 1 mà không phải gạch đầu dòng
  if (shift < -6 * prev.size) return false;
  return true;
}

function lineHeightOf(group: Line[]) {
  if (group.length >= 2) return median(group.slice(1).map((line, i) => line.baseline - group[i].baseline));
  return Math.round(group[0].size * 1.15 * 10) / 10;
}

function measureRuns(runs: RunModel[], measure: MeasureText | undefined): { width: number; chars: number } | null {
  if (!measure) return null;
  let width = 0;
  let chars = 0;
  for (const run of runs) {
    if (run.kind !== "text") continue;
    const w = measure(run.text, { family: run.font, bold: run.bold, italic: run.italic }, run.script ? run.size * 0.65 : run.size);
    if (w === null) return null;
    width += w;
    chars += run.text.length;
  }
  return { width, chars };
}

/** Co khoảng cách ký tự khi chữ trong Word sẽ rộng hơn PDF (tránh bị xuống dòng sai chỗ / tràn trang). */
function fitSpacing(lineRuns: RunModel[][], available: number[], measure: MeasureText | undefined, allRuns: RunModel[]) {
  let spacing = 0;
  lineRuns.forEach((runs, i) => {
    const measured = measureRuns(runs, measure);
    if (!measured || measured.chars < 2) return;
    const over = measured.width - available[i] + 0.5;
    if (over > 0) spacing = Math.min(spacing, -over / (measured.chars - 1));
  });
  if (spacing < 0) {
    const value = Math.max(spacing, -1.5);
    for (const run of allRuns) if (run.kind === "text") run.spacing = Math.round(value * 20) / 20;
  }
}

function buildParagraph(group: Line[], colLeft: number, colRight: number, options: LayoutOptions, indentLevels: number[] = []): ParagraphModel {
  const first = group[0];
  const width = colRight - colLeft;
  const lineHeight = lineHeightOf(group);
  const top = first.baseline - (lineHeight - DESCENT * first.size);
  const base: Omit<ParagraphModel, "runs" | "align" | "indentLeft" | "indentRight" | "firstLine" | "tabs"> = {
    kind: "paragraph",
    spaceBefore: 0,
    lineHeight,
    top,
    bottom: top + group.length * lineHeight,
    left: Math.min(...group.map((line) => line.left)),
    right: Math.max(...group.map((line) => line.right)),
  };

  // Dòng có nhiều cụm chữ cách xa nhau → giữ vị trí bằng tab stop.
  if (group.length === 1 && first.chunks.length > 1) {
    const runs: RunModel[] = [];
    const tabs: TabStopModel[] = [];
    first.chunks.forEach((chunk, index) => {
      if (index > 0) {
        const isLast = index === first.chunks.length - 1;
        const rightAligned = isLast && Math.abs(chunk.right - colRight) < 3;
        tabs.push(rightAligned ? { position: colRight - colLeft, type: "right" } : { position: chunk.left - colLeft, type: "left" });
        runs.push({ kind: "tab" });
      }
      chunkRuns(chunk, first, runs);
    });
    // Mỗi cụm phải lọt trước tab kế tiếp.
    first.chunks.forEach((chunk, index) => {
      const next = first.chunks[index + 1];
      const limit = (next ? next.left : colRight) - chunk.left;
      const chunkOnly: RunModel[] = [];
      chunkRuns(chunk, first, chunkOnly);
      const measured = measureRuns(chunkOnly, options.measure);
      if (measured && measured.width > limit - 1 && measured.chars > 1) {
        const value = Math.max(-(measured.width - limit + 1.5) / (measured.chars - 1), -1.5);
        let tabIndex = 0;
        for (const run of runs) {
          if (run.kind === "tab") tabIndex += 1;
          else if (run.kind === "text" && tabIndex === index) run.spacing = Math.min(run.spacing, Math.round(value * 20) / 20);
        }
      }
    });
    return { ...base, runs, align: "left", indentLeft: Math.max(0, first.left - colLeft), indentRight: 0, firstLine: 0, tabs };
  }

  // Căn lề
  const lefts = group.map((line) => line.left);
  const rights = group.map((line) => line.right);
  const contLeft = group.length >= 2 ? median(lefts.slice(1)) : lefts[0];
  let align: ParagraphModel["align"] = "left";
  let indentLeft = contLeft - colLeft;
  let indentRight = 0;
  let firstLine = lefts[0] - contLeft;

  if (group.length >= 2) {
    const body = rights.slice(0, -1);
    const maxRight = Math.max(...rights);
    if (Math.max(...body) - Math.min(...body) < 2.5) {
      align = "justify";
      indentRight = Math.max(0, colRight - Math.max(...body));
    } else if (colRight - maxRight > 2 * first.size) {
      indentRight = Math.max(0, colRight - maxRight - 0.6 * first.size);
    }
  } else {
    const left = lefts[0];
    const right = rights[0];
    const center = (left + right) / 2;
    const colCenter = (colLeft + colRight) / 2;
    // Căn giữa trong cả vùng chữ, hoặc trong một khối thụt lề có ở các dòng khác của trang.
    const centeredLevel = left - colLeft > 6 ? [0, ...indentLevels].find((level) => Math.abs(center - (colLeft + level + colRight) / 2) < 3 && left - colLeft > level + 6) : undefined;
    if (centeredLevel !== undefined) {
      align = "center";
      indentLeft = centeredLevel;
      firstLine = 0;
    } else if (Math.abs(right - colRight) < 3 && left - colLeft > 0.25 * width) {
      align = "right";
      indentLeft = 0;
      firstLine = 0;
      indentRight = Math.max(0, colRight - right);
    } else {
      // Căn giữa theo tâm trang thay vì tâm vùng chữ (lề trái/phải khác nhau)
      const shiftedCenter = Math.abs(center - colCenter) < 0.2 * width && left - colLeft > 0.15 * width && colRight - right > 0.15 * width && Math.abs(left - colLeft - (colRight - right)) > 6;
      if (shiftedCenter && Math.abs(center - colCenter) < 40) {
        align = "center";
        firstLine = 0;
        const diff = 2 * center - colLeft - colRight;
        indentLeft = Math.max(0, diff);
        indentRight = Math.max(0, -diff);
      }
    }
  }

  // Ghép các dòng thành một đoạn
  const runs: RunModel[] = [];
  const perLine: RunModel[][] = [];
  group.forEach((line, index) => {
    const lineRuns: RunModel[] = [];
    for (const chunk of line.chunks) chunkRuns(chunk, line, lineRuns);
    perLine.push(lineRuns.map((run) => ({ ...run })));
    if (index > 0) {
      if (options.keepLineBreaks) runs.push({ kind: "break" });
      else {
        const last = runs[runs.length - 1];
        const endsWithHyphen = last?.kind === "text" && /[-­]$/.test(last.text);
        if (last?.kind === "text" && last.text.endsWith("­")) last.text = last.text.slice(0, -1);
        if (!endsWithHyphen) appendSpace(runs);
      }
    }
    for (const run of lineRuns) {
      const last = runs[runs.length - 1];
      if (run.kind === "text" && last?.kind === "text" && last.font === run.font && last.size === run.size && last.bold === run.bold && last.italic === run.italic && last.color === run.color && last.underline === run.underline && last.strike === run.strike && last.script === run.script) {
        last.text += run.text;
      } else {
        runs.push(run);
      }
    }
  });

  // Mọi dòng phải lọt trong bề ngang Word dành cho nó, nếu không Word sẽ xuống dòng sai chỗ và đẩy trang.
  const available = group.map((_, i) => width - indentLeft - indentRight - (i === 0 ? firstLine : 0));
  fitSpacing(perLine, available, options.measure, runs);

  return { ...base, runs, align, indentLeft: Math.max(0, indentLeft), indentRight, firstLine, tabs: [] };
}

/** Các mức thụt lề (so với lề trái) mà ít nhất 2 dòng cùng dùng. */
function indentLevelsOf(lines: Line[], colLeft: number) {
  const counts = new Map<number, number>();
  for (const line of lines) {
    const level = Math.round(line.left - colLeft);
    if (level > 3) counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, n]) => n >= 2).map(([level]) => level);
}

export function buildParagraphs(lines: Line[], colLeft: number, colRight: number, options: LayoutOptions = {}): ParagraphModel[] {
  const levels = indentLevelsOf(lines, colLeft);
  const groups: Line[][] = [];
  for (const line of lines) {
    const current = groups[groups.length - 1];
    if (current && canJoin(current, line, colLeft, colRight)) current.push(line);
    else groups.push([line]);
  }
  return groups.map((group) => buildParagraph(group, colLeft, colRight, options, levels));
}

/** Đặt khoảng cách trước mỗi khối để khối nằm đúng toạ độ dọc (tính từ `start`). */
function applySpacing<T extends BlockModel>(blocks: T[], start: number): T[] {
  let cursor = start;
  for (const block of blocks) {
    block.spaceBefore = Math.max(0, block.top - cursor);
    const height = block.bottom - block.top;
    cursor = Math.max(cursor, block.top) + height;
  }
  return blocks;
}

/* ------------------------------ Vùng nhiều cột ------------------------------ */

type Interval = { a: number; b: number };
type ColumnRegion = { start: number; end: number; gutters: Interval[] };

function freeIntervals(line: Line, left: number, right: number): Interval[] {
  const result: Interval[] = [];
  let cursor = left;
  for (const chunk of line.chunks) {
    if (chunk.left > cursor) result.push({ a: cursor, b: chunk.left });
    cursor = Math.max(cursor, chunk.right);
  }
  if (cursor < right) result.push({ a: cursor, b: right });
  return result;
}

function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const x of a) for (const y of b) {
    const lo = Math.max(x.a, y.a);
    const hi = Math.min(x.b, y.b);
    if (hi > lo) result.push({ a: lo, b: hi });
  }
  return result;
}

/** Tìm các đoạn liên tiếp nhiều dòng có "rãnh" trống dọc ở giữa → bố cục nhiều cột. */
export function detectColumnRegions(lines: Line[], colLeft: number, colRight: number): ColumnRegion[] {
  const minGutter = 12;
  const interior = (iv: Interval) => iv.b - iv.a >= minGutter && iv.a > colLeft + 5 && iv.b < colRight - 5;
  const regions: ColumnRegion[] = [];
  let i = 0;
  while (i < lines.length) {
    let current = freeIntervals(lines[i], colLeft, colRight);
    let j = i + 1;
    while (j < lines.length) {
      const next = intersectIntervals(current, freeIntervals(lines[j], colLeft, colRight));
      if (!next.some(interior)) break;
      current = next;
      j += 1;
    }
    const gutters = current.filter(interior);
    const slice = lines.slice(i, j);
    const bothSides = slice.filter((line) => gutters.some((g) => line.chunks.some((c) => c.right <= g.a) && line.chunks.some((c) => c.left >= g.b))).length;
    if (gutters.length > 0 && slice.length >= 3 && bothSides >= 2) {
      regions.push({ start: i, end: j, gutters });
      i = j;
    } else {
      i += 1;
    }
  }
  return regions;
}

function columnsBlock(lines: Line[], gutters: Interval[], options: LayoutOptions): TableModel {
  const left = Math.min(...lines.map((line) => line.left));
  const right = Math.max(...lines.map((line) => line.right));
  const bounds = [left, ...gutters.map((g) => (g.a + g.b) / 2), right];
  const top = Math.min(...lines.map((line) => line.top));

  const cells: CellModel[] = [];
  let bottom = Math.max(...lines.map((line) => line.bottom));
  for (let c = 0; c < bounds.length - 1; c += 1) {
    const lo = bounds[c];
    const hi = bounds[c + 1];
    const columnLines = lines
      .map((line) => line.chunks.filter((chunk) => (chunk.left + chunk.right) / 2 >= lo && (chunk.left + chunk.right) / 2 < hi))
      .filter((chunks) => chunks.length > 0)
      .map((chunks) => finalizeLine(chunks.flatMap((chunk) => chunk.spans)));
    const paragraphs = applySpacing(buildParagraphs(columnLines, lo, hi, options), top);
    if (paragraphs.length > 0) bottom = Math.max(bottom, top + paragraphs.reduce((sum, p) => sum + p.spaceBefore + (p.bottom - p.top), 0));
    cells.push({ colSpan: 1, rowSpan: 1, width: hi - lo, verticalAlign: "top", borders: { top: null, bottom: null, left: null, right: null }, fill: null, paragraphs });
  }

  return {
    kind: "table",
    left,
    columnWidths: bounds.slice(1).map((b, k) => b - bounds[k]),
    rows: [{ height: bottom - top, cells }],
    borderless: true,
    spaceBefore: 0,
    top,
    bottom,
  };
}

/* --------------------------------- Bảng --------------------------------- */

function cellRect(table: TableGrid, cell: TableGrid["cells"][number]) {
  return {
    left: table.xs[cell.col],
    right: table.xs[cell.col + cell.colSpan],
    top: table.ys[cell.row],
    bottom: table.ys[cell.row + cell.rowSpan],
  };
}

function tableBlock(table: TableGrid, buckets: Map<TableGrid["cells"][number], TextSpan[]>, options: LayoutOptions): TableModel {
  const rows: TableModel["rows"] = [];
  for (let r = 0; r < table.ys.length - 1; r += 1) {
    const cells: CellModel[] = [];
    for (const cell of table.cells.filter((item) => item.row === r)) {
      const rect = cellRect(table, cell);
      const lines = groupLines(buckets.get(cell) ?? []);
      const paragraphs = applySpacing(buildParagraphs(lines, rect.left + CELL_PADDING, rect.right - CELL_PADDING, options), rect.top);
      cells.push({
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
        width: rect.right - rect.left,
        verticalAlign: "top",
        borders: cell.borders,
        fill: cell.fill,
        paragraphs,
      });
    }
    rows.push({ height: table.ys[r + 1] - table.ys[r], cells });
  }
  return {
    kind: "table",
    left: table.xs[0],
    columnWidths: table.xs.slice(1).map((x, k) => x - table.xs[k]),
    rows,
    borderless: false,
    spaceBefore: 0,
    top: table.ys[0],
    bottom: table.ys[table.ys.length - 1],
  };
}

/* --------------------------------- Trang --------------------------------- */

const extentOf = (block: BlockModel) =>
  block.kind === "paragraph" ? { left: block.left, right: block.right } : { left: block.left, right: block.left + block.columnWidths.reduce((sum, w) => sum + w, 0) };

/**
 * Xếp các khối theo chiều dọc: khối nối tiếp nhận khoảng cách trước; đoạn văn nằm BÊN CẠNH
 * một khối đã xếp (chồng theo chiều dọc, tách rời theo chiều ngang) được đặt tuyệt đối bằng frame
 * để không đẩy phần còn lại của trang xuống. Trả về toạ độ đáy nội dung.
 */
function placeBlocks(blocks: BlockModel[], start: number, colLeft: number): number {
  let cursor = start;
  const placed: BlockModel[] = [];
  for (const block of blocks) {
    const extent = extentOf(block);
    const beside = placed.some((other) => {
      const o = extentOf(other);
      const vertical = Math.min(other.bottom, block.bottom) - Math.max(other.top, block.top);
      const horizontal = Math.min(o.right, extent.right) - Math.max(o.left, extent.left);
      return vertical > 0.3 * Math.min(other.bottom - other.top, block.bottom - block.top) && horizontal < 2;
    });
    if (block.kind === "paragraph" && beside) {
      const firstText = block.runs.find((run): run is Extract<RunModel, { kind: "text" }> => run.kind === "text");
      const size = firstText?.size ?? 12;
      const shift = block.left - colLeft;
      block.frame = { x: block.left, y: block.top, width: block.right - block.left + Math.max(2, size * 0.6), height: block.bottom - block.top };
      block.tabs = block.tabs.map((tab) => ({ ...tab, position: Math.max(0, tab.position - shift) }));
      block.indentLeft = block.firstLine < 0 ? -block.firstLine : 0;
      block.indentRight = 0;
      if (block.align === "center" || block.align === "right") block.firstLine = 0;
      block.spaceBefore = 0;
      continue;
    }
    block.spaceBefore = Math.max(0, block.top - cursor);
    cursor = Math.max(cursor, block.top) + (block.bottom - block.top);
    placed.push(block);
  }
  return cursor;
}

export function layoutPage(input: PageInput, options: LayoutOptions = {}): PageModel {
  const spans = harmonizeColors(dedupeSpans(input.spans));

  // Chữ nằm trong ô bảng thuộc về ô đó.
  const buckets = new Map<TableGrid["cells"][number], TextSpan[]>();
  const flow: TextSpan[] = [];
  for (const span of spans) {
    const cx = span.x + span.width / 2;
    const cy = span.baseline - 0.3 * span.size;
    let placed = false;
    for (const table of input.tables) {
      for (const cell of table.cells) {
        const rect = cellRect(table, cell);
        if (cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom) {
          buckets.set(cell, [...(buckets.get(cell) ?? []), span]);
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) flow.push(span);
  }

  const lines = groupLines(flow);
  const lefts = [...lines.map((line) => line.left), ...input.tables.map((table) => table.xs[0])];
  const rights = [...lines.map((line) => line.right), ...input.tables.map((table) => table.xs[table.xs.length - 1])];
  const hint = options.documentMargins;
  const marginLeft = Math.max(0, Math.min(lefts.length ? Math.min(...lefts) : Infinity, hint?.left ?? Infinity, lefts.length ? Infinity : 72));
  const marginRight = Math.max(0, Math.min(rights.length ? input.width - Math.max(...rights) : Infinity, hint?.right ?? Infinity, rights.length ? Infinity : 72));
  const colLeft = marginLeft;
  const colRight = input.width - marginRight;

  const blocks: BlockModel[] = [];
  const regions = detectColumnRegions(lines, colLeft, colRight);
  let cursor = 0;
  for (const region of [...regions, { start: lines.length, end: lines.length, gutters: [] }]) {
    if (region.start > cursor) blocks.push(...buildParagraphs(lines.slice(cursor, region.start), colLeft, colRight, options));
    if (region.end > region.start) blocks.push(columnsBlock(lines.slice(region.start, region.end), region.gutters, options));
    cursor = region.end;
  }
  for (const table of input.tables) blocks.push(tableBlock(table, buckets, options));
  blocks.sort((a, b) => a.top - b.top);

  const contentTop = blocks.length ? Math.max(0, Math.min(...blocks.map((block) => block.top))) : 72;
  const contentBottom = placeBlocks(blocks, contentTop, colLeft);

  return {
    width: input.width,
    height: input.height,
    margins: {
      top: contentTop,
      left: marginLeft,
      right: marginRight,
      bottom: Math.min(36, Math.max(0, input.height - contentBottom - 4)),
    },
    blocks,
    graphics: input.graphics,
  };
}
