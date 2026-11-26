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
  review: "Xong · chờ bạn xem",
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
  lastScanDate: string;
  scanPending: boolean;
};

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
});

export const projectUpdateSchema = z.object({
  id: z.string().min(1),
  name: line(80),
  checks: z.array(line(300)).max(10),
  setup: z.string().trim().max(300),
  push: z.boolean(),
  pr: z.boolean(),
  autoScan: z.boolean(),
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
