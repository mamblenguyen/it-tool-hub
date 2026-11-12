// So sánh kết quả nhận dạng với văn bản gốc theo từng từ (tỉ lệ lỗi từ - WER), để biết nhận dạng đúng bao nhiêu
// và sai ở đâu. Không phân biệt hoa/thường và dấu câu; CÓ phân biệt dấu thanh (vì "tranh" ≠ "tránh").

export type DiffOp =
  | { op: "same"; ref: string; hyp: string }
  | { op: "sub"; ref: string; hyp: string }
  | { op: "del"; ref: string }
  | { op: "ins"; hyp: string };

export type Comparison = { ops: DiffOp[]; refWords: number; errors: number; /** 0..1 */ accuracy: number };

const MAX_WORDS = 3000;

/** Tách từ, giữ nguyên chữ để hiển thị; khóa so sánh là chữ thường, bỏ dấu câu. */
function words(text: string) {
  return (text.normalize("NFC").match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu) ?? []).slice(0, MAX_WORDS);
}
const key = (w: string) => w.toLowerCase();
const bare = (w: string) => w.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
/** "tranh"/"tránh", "Nagato"/"Naga": same letters without marks, or same start */
const alike = (a: string, b: string) => bare(a) === bare(b) || bare(a).slice(0, 2) === bare(b).slice(0, 2);

export function compareTranscript(reference: string, hypothesis: string): Comparison {
  const r = words(reference);
  const h = words(hypothesis);
  const n = r.length;
  const m = h.length;
  // Levenshtein over words, keeping the full table for the backtrace
  const d: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    const ri = key(r[i - 1]);
    for (let j = 1; j <= m; j++) {
      const cost = ri === key(h[j - 1]) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j - 1] + cost, d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  const ops: DiffOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const diag = i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (key(r[i - 1]) === key(h[j - 1]) ? 0 : 1);
    const canDel = i > 0 && d[i][j] === d[i - 1][j] + 1;
    const canIns = j > 0 && d[i][j] === d[i][j - 1] + 1;
    // several alignments may cost the same: pair two words as "said X instead of Y" only when they look alike,
    // otherwise show a missing / extra word (reads better: "tranh → tránh", "và" missing)
    const pairIt = diag && (key(r[i - 1]) === key(h[j - 1]) || alike(r[i - 1], h[j - 1]) || (!canDel && !canIns));
    if (pairIt) {
      ops.push(key(r[i - 1]) === key(h[j - 1]) ? { op: "same", ref: r[i - 1], hyp: h[j - 1] } : { op: "sub", ref: r[i - 1], hyp: h[j - 1] });
      i--;
      j--;
    } else if (canDel) {
      ops.push({ op: "del", ref: r[i - 1] });
      i--;
    } else {
      ops.push({ op: "ins", hyp: h[j - 1] });
      j--;
    }
  }
  ops.reverse();
  const errors = d[n][m];
  return { ops, refWords: n, errors, accuracy: n ? Math.max(0, 1 - errors / n) : m ? 0 : 1 };
}
