/**
 * Thuật toán diff Myers (O((N+M)·D)) trên dãy khoá: tìm chuỗi thao tác giữ nguyên / xoá / thêm ngắn nhất.
 * Dùng cho cả cấp đoạn văn lẫn cấp từ.
 */

export type DiffOp = {
  op: "equal" | "delete" | "insert";
  /** Khoảng [a0, a1) trong dãy cũ và [b0, b1) trong dãy mới */
  a0: number;
  a1: number;
  b0: number;
  b1: number;
};

/** Giới hạn số bước — tài liệu khác nhau hoàn toàn thì coi như thay toàn bộ, tránh treo trình duyệt. */
const MAX_EDIT_DISTANCE = 6000;

function push(ops: DiffOp[], op: DiffOp["op"], a: number, b: number) {
  const last = ops[ops.length - 1];
  if (last && last.op === op && last.a1 === a && last.b1 === b) {
    if (op !== "insert") last.a1 += 1;
    if (op !== "delete") last.b1 += 1;
    return;
  }
  ops.push({ op, a0: a, a1: op === "insert" ? a : a + 1, b0: b, b1: op === "delete" ? b : b + 1 });
}

function myersCore(a: string[], b: string[], offsetA: number, offsetB: number, ops: DiffOp[]) {
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return;
  if (n === 0 || m === 0 || n + m > 2 * MAX_EDIT_DISTANCE * 10) {
    for (let i = 0; i < n; i += 1) push(ops, "delete", offsetA + i, offsetB);
    for (let j = 0; j < m; j += 1) push(ops, "insert", offsetA + n, offsetB + j);
    return;
  }

  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3).fill(-1);
  v[offset + 1] = 0;
  const trace: Int32Array[] = [];
  let found = false;

  for (let d = 0; d <= Math.min(max, MAX_EDIT_DISTANCE) && !found; d += 1) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }

  if (!found) {
    for (let i = 0; i < n; i += 1) push(ops, "delete", offsetA + i, offsetB);
    for (let j = 0; j < m; j += 1) push(ops, "insert", offsetA + n, offsetB + j);
    return;
  }

  // Lần ngược lại các bước để lấy chuỗi thao tác.
  const steps: Array<[DiffOp["op"], number, number]> = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0; d -= 1) {
    const snapshot = trace[d];
    const at = (k: number) => snapshot[k + d + 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      steps.push(["equal", x - 1, y - 1]);
      x -= 1;
      y -= 1;
    }
    if (d > 0) {
      if (x === prevX) steps.push(["insert", x, y - 1]);
      else steps.push(["delete", x - 1, y]);
    }
    x = prevX;
    y = prevY;
  }
  for (let s = steps.length - 1; s >= 0; s -= 1) {
    const [op, i, j] = steps[s];
    push(ops, op, offsetA + i, offsetB + j);
  }
}

export function diffKeys(a: string[], b: string[]): DiffOp[] {
  const ops: DiffOp[] = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    push(ops, "equal", start, start);
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  myersCore(a.slice(start, endA), b.slice(start, endB), start, start, ops);
  for (let i = 0; i < a.length - endA; i += 1) push(ops, "equal", endA + i, endB + i);
  return ops;
}
