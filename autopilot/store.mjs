// Lưu trạng thái Autopilot trong 1 file JSON (không cần DB, không phụ thuộc Vercel).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const DATA = process.env.AUTOPILOT_DATA || path.join(import.meta.dirname, "data");
export const LOGS = path.join(DATA, "logs");
export const WORKTREES = path.join(DATA, "worktrees");
export const REPOS = path.join(DATA, "repos");
for (const d of [DATA, LOGS, WORKTREES, REPOS]) fs.mkdirSync(d, { recursive: true });

const FILE = path.join(DATA, "state.json");

const fresh = () => ({
  config: {
    token: crypto.randomBytes(18).toString("hex"),
    maxParallel: 2, // tổng số việc chạy cùng lúc (hạn mức gói là dùng chung)
    scanTime: "08:00", // giờ tự quét + báo cáo mỗi ngày
    pausedUntil: 0,
    taskTimeoutMin: 45,
  },
  projects: [],
  tasks: [],
  reports: [],
});

let state;
try {
  state = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const base = fresh();
  state.config = { ...base.config, ...state.config };
  state.projects ??= [];
  state.tasks ??= [];
  state.reports ??= [];
} catch {
  state = fresh();
}

function persist() {
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, FILE);
}

export const get = () => state;

/** Sửa state rồi ghi đĩa. */
export function update(fn) {
  const r = fn(state);
  persist();
  return r;
}

export const uid = (n = 6) => crypto.randomBytes(n).toString("hex");
export const now = () => Date.now();

persist();
