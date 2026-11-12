/**
 * Dựng bảng từ các đường kẻ ngang/dọc: tìm lưới, xác định ô gộp (thiếu đường kẻ giữa 2 ô),
 * và viền từng cạnh ô.
 */
import type { Border, GridCell, Segment, TableGrid, TextSpan } from "./model";

const TOL = 2.5; // pt
/** Đường kẻ đôi (2 nét cách nhau vài pt) được coi là một đường lưới. */
const DOUBLE_LINE = 4.5;

function cluster(values: number[], tol = TOL): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const value of sorted) {
    const last = groups[groups.length - 1];
    if (last && value - last[last.length - 1] <= tol) last.push(value);
    else groups.push([value]);
  }
  return groups.map((group) => group.reduce((sum, v) => sum + v, 0) / group.length);
}

class UnionFind {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  union(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

function intersects(h: Segment, v: Segment) {
  return v.x1 >= h.x1 - TOL && v.x1 <= h.x2 + TOL && h.y1 >= v.y1 - TOL && h.y1 <= v.y2 + TOL;
}

/** Đường kẻ phủ ≥ 60% đoạn [from, to] tại toạ độ `at` (trả về đường kẻ đó). */
function coverage(lines: Segment[], at: number, from: number, to: number): Segment | null {
  const length = to - from;
  if (length <= 0) return null;
  let covered = 0;
  let best: Segment | null = null;
  for (const line of lines) {
    const pos = line.orientation === "h" ? line.y1 : line.x1;
    if (Math.abs(pos - at) > DOUBLE_LINE) continue;
    const a = line.orientation === "h" ? line.x1 : line.y1;
    const b = line.orientation === "h" ? line.x2 : line.y2;
    const overlap = Math.min(b, to) - Math.max(a, from);
    if (overlap > 0) {
      covered += overlap;
      best = line;
    }
  }
  return covered >= 0.6 * length ? best : null;
}

const toBorder = (segment: Segment | null): Border => (segment ? { thickness: segment.thickness, color: segment.color } : null);

export function detectTables(segments: Segment[], page: { width: number; height: number }): TableGrid[] {
  const ids = segments.map((_, i) => i);
  const hIds = ids.filter((i) => segments[i].orientation === "h");
  const vIds = ids.filter((i) => segments[i].orientation === "v");
  const uf = new UnionFind(segments.length);
  for (const h of hIds) for (const v of vIds) if (intersects(segments[h], segments[v])) uf.union(h, v);

  const components = new Map<number, number[]>();
  for (const i of [...hIds, ...vIds]) {
    const root = uf.find(i);
    components.set(root, [...(components.get(root) ?? []), i]);
  }

  const tables: TableGrid[] = [];
  for (const memberIds of components.values()) {
    const hs = memberIds.filter((i) => segments[i].orientation === "h").map((i) => segments[i]);
    const vs = memberIds.filter((i) => segments[i].orientation === "v").map((i) => segments[i]);
    if (hs.length < 2 || vs.length < 2) continue;

    const xs = cluster(vs.map((v) => v.x1), DOUBLE_LINE);
    const ys = cluster(hs.map((h) => h.y1), DOUBLE_LINE);
    if (xs.length < 2 || ys.length < 2) continue;

    const width = xs[xs.length - 1] - xs[0];
    const height = ys[ys.length - 1] - ys[0];
    if (width < 20 || height < 8) continue;
    // Khung viền cả trang / khung lớn bao toàn bộ nội dung: coi là hình trang trí, không phải bảng.
    if (xs.length === 2 && ys.length === 2 && width * height > page.width * page.height * 0.35) continue;

    const rows = ys.length - 1;
    const cols = xs.length - 1;
    const vBoundary = (r: number, k: number) => coverage(vs, xs[k], ys[r], ys[r + 1]);
    const hBoundary = (k: number, c: number) => coverage(hs, ys[k], xs[c], xs[c + 1]);

    // Gộp các ô kề nhau khi không có đường kẻ ngăn giữa.
    const cellUf = new UnionFind(rows * cols);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (c > 0 && !vBoundary(r, c)) cellUf.union(r * cols + c, r * cols + c - 1);
        if (r > 0 && !hBoundary(r, c)) cellUf.union(r * cols + c, (r - 1) * cols + c);
      }
    }
    const groups = new Map<number, number[]>();
    for (let k = 0; k < rows * cols; k += 1) {
      const root = cellUf.find(k);
      groups.set(root, [...(groups.get(root) ?? []), k]);
    }

    const cells: GridCell[] = [];
    const makeCell = (r0: number, c0: number, r1: number, c1: number): GridCell => {
      const pick = (items: Array<Segment | null>) => (items.every(Boolean) ? toBorder(items[0]) : toBorder(items.find(Boolean) ?? null));
      return {
        row: r0,
        col: c0,
        rowSpan: r1 - r0 + 1,
        colSpan: c1 - c0 + 1,
        borders: {
          top: pick(Array.from({ length: c1 - c0 + 1 }, (_, i) => hBoundary(r0, c0 + i))),
          bottom: pick(Array.from({ length: c1 - c0 + 1 }, (_, i) => hBoundary(r1 + 1, c0 + i))),
          left: pick(Array.from({ length: r1 - r0 + 1 }, (_, i) => vBoundary(r0 + i, c0))),
          right: pick(Array.from({ length: r1 - r0 + 1 }, (_, i) => vBoundary(r0 + i, c1 + 1))),
        },
        fill: null,
      };
    };

    for (const members of groups.values()) {
      const rs = members.map((k) => Math.floor(k / cols));
      const cs = members.map((k) => k % cols);
      const r0 = Math.min(...rs);
      const r1 = Math.max(...rs);
      const c0 = Math.min(...cs);
      const c1 = Math.max(...cs);
      if ((r1 - r0 + 1) * (c1 - c0 + 1) === members.length) {
        cells.push(makeCell(r0, c0, r1, c1));
      } else {
        // Vùng gộp không phải hình chữ nhật: giữ từng ô riêng.
        for (const k of members) cells.push(makeCell(Math.floor(k / cols), k % cols, Math.floor(k / cols), k % cols));
      }
    }
    cells.sort((a, b) => a.row - b.row || a.col - b.col);
    tables.push({ xs, ys, cells, segmentIds: memberIds });
  }

  return tables.sort((a, b) => a.ys[0] - b.ys[0]);
}

/**
 * Chỉ giữ những lưới thực sự là bảng: có chữ bên trong và ô không quá nhỏ.
 * Lưới không chữ (mã QR, lưới con dấu, ô ký tên trống…) được để lại làm hình.
 */
export function keepTextTables(tables: TableGrid[], spans: TextSpan[]): TableGrid[] {
  const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
  return tables.filter((table) => {
    const widths = table.xs.slice(1).map((x, k) => x - table.xs[k]);
    const heights = table.ys.slice(1).map((y, k) => y - table.ys[k]);
    if (median(widths) < 10 || median(heights) < 8) return false;
    const left = table.xs[0];
    const right = table.xs[table.xs.length - 1];
    const top = table.ys[0];
    const bottom = table.ys[table.ys.length - 1];
    return spans.some((span) => {
      const cx = span.x + span.width / 2;
      const cy = span.baseline - 0.3 * span.size;
      return cx > left && cx < right && cy > top && cy < bottom;
    });
  });
}

/**
 * Đường kẻ mảnh nằm ngay dưới chân chữ → gạch chân. Đánh dấu `underline` cho span và
 * trả về chỉ số các segment đã dùng (để không vẽ thành hình nữa).
 */
export function applyUnderlines(spans: TextSpan[], segments: Segment[], skip: Set<number>): number[] {
  const used: number[] = [];
  segments.forEach((segment, id) => {
    if (skip.has(id) || segment.orientation !== "h" || segment.thickness > 2.5) return;
    const overlapping = spans.filter((span) => Math.min(segment.x2, span.x + span.width) - Math.max(segment.x1, span.x) >= 0.6 * span.width);
    const offset = (span: TextSpan) => segment.y1 - span.baseline;
    const under = overlapping.filter((span) => offset(span) >= -0.05 * span.size && offset(span) <= 0.35 * span.size);
    // Nét ngang cắt qua giữa thân chữ → gạch ngang (strike).
    const through = overlapping.filter((span) => offset(span) <= -0.15 * span.size && offset(span) >= -0.45 * span.size);
    const hits = under.length ? under : through;
    if (hits.length === 0) return;
    const covered = hits.reduce((sum, span) => sum + span.width, 0);
    // Đường kẻ dài hơn hẳn phần chữ (dòng kẻ để điền) thì không phải gạch chân.
    if (segment.x2 - segment.x1 > covered + 3 * hits[0].size) return;
    for (const span of hits) {
      if (under.length) span.underline = true;
      else span.strike = true;
    }
    used.push(id);
  });
  return used;
}
