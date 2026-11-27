import { z } from "zod";

/** Dùng được cả ở client lẫn server (không import gì của server). */

export const TASK_STATUSES = ["proposed", "todo", "approved", "running", "review", "done", "failed", "rejected"] as const;
export type AutopilotStatus = (typeof TASK_STATUSES)[number];
export type AutopilotPriority = "high" | "medium" | "low";

export const STATUS_LABELS: Record<AutopilotStatus, string> = {
  proposed: "AI đề xuất",
  todo: "Chờ bạn duyệt",
  approved: "Đã xác nhận · đang xếp hàng",
  running: "Đang chạy",
  review: "Đã xong · chờ bạn xem & merge",
  done: "Hoàn tất",
  failed: "Lỗi",
  rejected: "Đã từ chối",
};

export const PRIORITY_LABELS: Record<AutopilotPriority, string> = { high: "Cao", medium: "Vừa", low: "Thấp" };

/** Hiển thị theo thứ tự này: việc đang cần chú ý lên trước */
export const STATUS_ORDER: readonly AutopilotStatus[] = ["running", "approved", "review", "proposed", "todo", "failed", "rejected", "done"];

/** Việc nào được tick để xác nhận chạy */
export const SELECTABLE: readonly AutopilotStatus[] = ["proposed", "todo", "failed", "rejected"];
export const REJECTABLE: readonly AutopilotStatus[] = ["proposed", "todo", "approved", "running"];
export const DELETABLE: readonly AutopilotStatus[] = ["done", "rejected", "failed", "proposed", "todo"];

export const isStatus = (v: string): v is AutopilotStatus => (TASK_STATUSES as readonly string[]).includes(v);

export type ProjectDTO = {
  id: string;
  name: string;
  source: string;
  path: string;
  state: "PENDING" | "READY" | "ERROR";
  error: string;
  baseBranch: string;
  checks: string[];
  setup: string;
  push: boolean;
  pr: boolean;
  autoScan: boolean;
  /** Tài khoản GitHub của dự án; null = đăng nhập GitHub sẵn có trên máy worker */
  githubAccountId: string | null;
  lastScanDate: string;
  scanPending: boolean;
};

export type AccountKind = "claude" | "github";
export type AccountStatus = "pending" | "ok" | "limited" | "invalid";

/** Không bao giờ chứa token; chỉ có `hint` (4 ký tự cuối) để nhận ra */
export type AccountDTO = {
  id: string;
  kind: AccountKind;
  label: string;
  hint: string;
  enabled: boolean;
  priority: number;
  status: AccountStatus;
  limitedUntil: string | null;
  lastError: string;
  login: string;
  lastUsedAt: string | null;
};

/** Tài khoản có dùng được lúc này không (bật, đã kiểm tra, không hết hạn mức) */
export function accountUsable(a: { enabled: boolean; status: string; limitedUntil: string | number | Date | null }, at = Date.now()): boolean {
  if (!a.enabled || a.status === "invalid" || a.status === "pending") return false;
  if (a.status === "limited" && a.limitedUntil && new Date(a.limitedUntil).getTime() > at) return false;
  return true;
}

export type TaskDTO = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: AutopilotPriority;
  status: AutopilotStatus;
  source: "user" | "ai";
  branch: string;
  result: string;
  stat: string;
  prUrl: string;
  pushNote: string;
  attempts: number;
  updatedAt: string;
};

export type ReportDTO = { id: string; projectId: string; text: string; added: number; createdAt: string };

export type Snapshot = {
  projects: ProjectDTO[];
  tasks: TaskDTO[];
  reports: ReportDTO[];
  accounts: AccountDTO[];
  worker: { online: boolean; seenAt: string | null; pausedUntil: string | null };
};

export type TaskDetail = { log: string; diff: string };

/** Worker gọi hub mỗi ~5 giây; im lặng quá lâu = coi như offline */
export const WORKER_ONLINE_MS = 45_000;

const line = (max: number) => z.string().trim().min(1).max(max);

export const projectInputSchema = z.object({
  // bắt đầu bằng "-" sẽ bị git hiểu là tuỳ chọn
  source: line(500).refine((v) => !v.startsWith("-"), "Đường dẫn hoặc URL không hợp lệ"),
  name: z.string().trim().max(80).optional().default(""),
  githubAccountId: z.string().min(1).max(40).nullable().optional().default(null),
});

export const projectUpdateSchema = z.object({
  id: z.string().min(1),
  name: line(80),
  checks: z.array(line(300)).max(10),
  setup: z.string().trim().max(300),
  push: z.boolean(),
  pr: z.boolean(),
  autoScan: z.boolean(),
  githubAccountId: z.string().min(1).max(40).nullable(),
});

export const accountInputSchema = z
  .object({
    kind: z.enum(["claude", "github"]),
    label: line(60),
    secret: z
      .string()
      .trim()
      .min(20, "Token quá ngắn")
      .max(500, "Token quá dài")
      .refine((v) => !/\s/.test(v), "Token không được chứa khoảng trắng"),
  })
  .superRefine((v, ctx) => {
    // API key tính tiền theo token; Autopilot chỉ dùng đăng nhập gói (setup-token)
    if (v.kind === "claude" && /^sk-ant-api/i.test(v.secret)) {
      ctx.addIssue({ code: "custom", path: ["secret"], message: "Đây là API key (tính tiền theo token). Hãy dùng token tạo bằng lệnh `claude setup-token`" });
    }
  });

export const accountUpdateSchema = z.object({
  id: z.string().min(1).max(40),
  label: line(60),
  enabled: z.boolean(),
  priority: z.number().int().min(0).max(1000),
});

export const taskInputSchema = z.object({
  projectId: z.string().min(1),
  title: line(200),
  description: z.string().trim().max(8000).optional().default(""),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
});

export const taskEditSchema = z.object({
  id: z.string().min(1),
  title: line(200),
  description: z.string().trim().max(8000),
  priority: z.enum(["high", "medium", "low"]),
});

/* ---------- Hiển thị kết quả ---------- */

export type DiffFile = { path: string; changes: number; plus: number; minus: number; binary: boolean };
export type DiffStat = { files: DiffFile[]; fileCount: number; insertions: number; deletions: number };

/**
 * Đọc đầu ra của `git diff --stat`:
 *   " backend/package.json | 1 +"  …  " 5 files changed, 29 insertions(+), 2 deletions(-)"
 * Số liệu tổng lấy từ dòng cuối (chính xác); số +/- từng file suy từ phần đồ thị nên chỉ là xấp xỉ khi diff rất lớn.
 */
export function parseDiffStat(stat: string): DiffStat | null {
  const files: DiffFile[] = [];
  let fileCount = 0;
  let insertions = 0;
  let deletions = 0;
  let hasSummary = false;
  for (const raw of stat.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const summary = line.match(/^\s*(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?/);
    if (summary) {
      hasSummary = true;
      fileCount = Number(summary[1]);
      insertions = Number(summary[2] ?? 0);
      deletions = Number(summary[3] ?? 0);
      continue;
    }
    const at = line.lastIndexOf(" | ");
    if (at < 0) continue;
    const path = line.slice(0, at).trim();
    const rest = line.slice(at + 3).trim();
    if (!path) continue;
    if (/^Bin\b/.test(rest)) {
      files.push({ path, changes: 0, plus: 0, minus: 0, binary: true });
      continue;
    }
    const m = rest.match(/^(\d+)\s*([+-]*)/);
    if (!m) continue;
    const changes = Number(m[1]);
    const graph = m[2];
    const plusMarks = (graph.match(/\+/g) ?? []).length;
    const minusMarks = (graph.match(/-/g) ?? []).length;
    const marks = plusMarks + minusMarks;
    const plus = marks ? Math.round((changes * plusMarks) / marks) : changes;
    files.push({ path, changes, plus, minus: Math.max(changes - plus, 0), binary: false });
  }
  if (!files.length && !hasSummary) return null;
  if (!hasSummary) {
    fileCount = files.length;
    insertions = files.reduce((n, f) => n + f.plus, 0);
    deletions = files.reduce((n, f) => n + f.minus, 0);
  }
  return { files, fileCount, insertions, deletions };
}

export type ReportSection = { title: string; body: string };

/** Tách báo cáo của Claude theo các mục "## Tiêu đề". Không có mục nào thì trả một phần không tiêu đề. */
export function parseReport(text: string): ReportSection[] {
  // Claude không được tự commit/push (hệ thống làm sau), nên câu "chưa commit/push" trong báo cáo cũ là sai; ẩn đi
  const src = text
    .replace(/\r\n/g, "\n")
    .replace(/^\s*[-*]?\s*chưa (?:commit|push)(?:[ ,]+(?:và |hoặc )?chưa (?:commit|push))?\.?\s*$/gim, "")
    .trim();
  if (!src) return [];
  const sections: ReportSection[] = [];
  let cur: ReportSection = { title: "", body: "" };
  for (const line of src.split("\n")) {
    const h = line.match(/^#{1,3}\s+(.+?)\s*#*$/);
    if (h) {
      if (cur.title || cur.body.trim()) sections.push({ title: cur.title, body: cur.body.trim() });
      cur = { title: h[1], body: "" };
    } else cur.body += line + "\n";
  }
  if (cur.title || cur.body.trim()) sections.push({ title: cur.title, body: cur.body.trim() });
  return sections;
}

/** Mục "Chưa kiểm chứng" mà Claude ghi "Không có" thì không cần cảnh báo */
export const isNoneText = (s: string) => /^[-*\s]*(không có|none|n\/a)[.\s]*$/i.test(s.trim());

/* ---------- Chống đề xuất lại việc đã có ---------- */

/** Chuẩn hóa tiêu đề để so sánh: bỏ dấu tiếng Việt, hoa/thường, ký tự đặc biệt */
export function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const STOP = new Set(["va", "cho", "cua", "o", "trong", "khi", "de", "voi", "the", "a", "an", "of", "to", "in", "for", "and"]);
const tokens = (s: string) => new Set(normalizeTitle(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)));

/**
 * Hai tiêu đề có nói về cùng một việc không. Claude hay diễn đạt lại một việc bằng chữ khác, nên ngoài trùng hẳn còn xét
 * độ giống về từ khóa (Jaccard ≥ 0.6) và trường hợp tiêu đề này nằm trọn trong tiêu đề kia.
 */
export function isSimilarTitle(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size < 3 || tb.size < 3) return false; // quá ngắn thì chỉ chấp nhận trùng hẳn
  const inter = [...ta].filter((w) => tb.has(w)).length;
  const union = ta.size + tb.size - inter;
  if (inter / union >= 0.6) return true;
  const [small, big] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  return small.size >= 4 && [...small].every((w) => big.has(w));
}
