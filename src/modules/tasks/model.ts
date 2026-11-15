// Shared by server and browser: data shapes, Vietnamese labels, date helpers and permission rules
// of the "Công việc" tool. Keep this file free of server-only imports.

export type TaskStatus = "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TaskKind = "GENERAL" | "CODE" | "API";
export type ProjectStatus = "ACTIVE" | "PLANNING" | "ON_HOLD";
export type MemberState = "PENDING" | "APPROVED";
export type TasksRole = "ADMIN" | "MANAGER" | "MEMBER";

export type Membership = { userId: string; state: MemberState };
export type ApiEndpointRef = {
  id: string; method: string; path: string; summary: string; href: string; available: boolean;
  space?: string; version?: string; group?: string; deprecated?: boolean; changeKind?: string; breaking?: boolean; changeVersion?: string | null; changedAt?: string | null;
};
export type ApiEndpointOption = ApiEndpointRef & { spaceId: string; groupId: string; space: string; version: string; group: string };

export type TaskDTO = {
  id: string;
  topic: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  kind: TaskKind;
  assigneeId: string | null;
  /** "yyyy-mm-dd" or null */
  dueDate: string | null;
  startDate: string | null;
  endDate: string | null;
  tags: string[];
  position: number;
  ownerId: string | null;
  members: Membership[];
  apiEndpoints: ApiEndpointRef[];
  /** dự án chứa công việc (bắt buộc) */
  projectId: string;
  createdAt: string;
  updatedAt: string;
};

export type ProjectDTO = {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  ownerId: string | null;
  members: Membership[];
  createdAt: string;
};

/** An account that may use the tool (can be picked as assignee). */
export type PersonDTO = { id: string; name: string; email: string; role: TasksRole };

export type Viewer = { id: string; name: string; role: TasksRole };

export type Snapshot = { tasks: TaskDTO[]; projects: ProjectDTO[]; people: PersonDTO[]; apiEndpoints: ApiEndpointOption[] };

/** Fields the task editor sends. Dates are "yyyy-mm-dd" or "". */
export type TaskInput = {
  title: string;
  topic: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  kind: TaskKind;
  apiEndpointIds: string[];
  assigneeId: string | null;
  dueDate: string;
  startDate: string;
  endDate: string;
  /** bắt buộc khi tạo; khi sửa, undefined = giữ nguyên dự án hiện tại. "" trên form = chưa chọn */
  projectId?: string;
};

/** Dự án "Chung": migration tạo tự động cho công việc cũ chưa có dự án (xem migration task_project_required) */
export const GENERAL_PROJECT_ID = "task-project-general";

/* ---------- Lịch sử thay đổi ---------- */

export type ActivityKind =
  | "task.create"
  | "task.update"
  | "task.delete"
  | "task.status"
  | "task.reschedule"
  | "task.join_request"
  | "task.join_approve"
  | "project.create"
  | "project.update"
  | "project.join_request"
  | "project.join_approve";

/** Một trường bị đổi; giá trị đã được định dạng sẵn để hiển thị ("" = trống) */
export type ActivityChange = { field: string; label: string; from: string; to: string };

export type ActivityDTO = {
  id: string;
  kind: ActivityKind;
  subject: string;
  taskId: string | null;
  projectId: string | null;
  actorId: string | null;
  actorName: string | null;
  changes: ActivityChange[];
  createdAt: string;
};

export type ActivityFilter = { projectId?: string | "none"; taskId?: string; actorId?: string; scope?: "task" | "project"; before?: string };

export const ACTIVITY_VERB: Record<ActivityKind, string> = {
  "task.create": "đã tạo công việc",
  "task.update": "đã sửa công việc",
  "task.delete": "đã xóa công việc",
  "task.status": "đã đổi trạng thái",
  "task.reschedule": "đã đổi hạn chót",
  "task.join_request": "đã xin tham gia công việc",
  "task.join_approve": "đã duyệt thành viên cho công việc",
  "project.create": "đã tạo dự án",
  "project.update": "đã sửa dự án",
  "project.join_request": "đã xin tham gia dự án",
  "project.join_approve": "đã duyệt thành viên cho dự án",
};

/* ---------- Labels ---------- */

export const STATUS_ORDER: TaskStatus[] = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"];
export const STATUS_LABELS: Record<TaskStatus, string> = { TODO: "Cần làm", IN_PROGRESS: "Đang làm", REVIEW: "Chờ duyệt", DONE: "Hoàn thành" };

export const PRIORITY_ORDER: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const PRIORITY_LABELS: Record<TaskPriority, string> = { LOW: "Thấp", MEDIUM: "Trung bình", HIGH: "Cao", CRITICAL: "Khẩn cấp" };

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = { ACTIVE: "Đang triển khai", PLANNING: "Lên kế hoạch", ON_HOLD: "Tạm dừng" };

export const DEFAULT_TOPIC = "Chung";
export const UNASSIGNED_LABEL = "Chưa giao";

/* ---------- Styles (light + dark) ---------- */

export const STATUS_PILL: Record<TaskStatus, string> = {
  TODO: "bg-slate-500/10 text-slate-700 ring-slate-500/30 dark:text-slate-200",
  IN_PROGRESS: "bg-amber-500/15 text-amber-800 ring-amber-500/40 dark:text-amber-200",
  REVIEW: "bg-violet-500/15 text-violet-800 ring-violet-500/40 dark:text-violet-200",
  DONE: "bg-emerald-500/15 text-emerald-800 ring-emerald-500/40 dark:text-emerald-200",
};
export const STATUS_DOT: Record<TaskStatus, string> = { TODO: "bg-slate-400", IN_PROGRESS: "bg-amber-500", REVIEW: "bg-violet-500", DONE: "bg-emerald-500" };
export const STATUS_BAR: Record<TaskStatus, string> = {
  TODO: "bg-slate-400 hover:bg-slate-500",
  IN_PROGRESS: "bg-amber-500 hover:bg-amber-600",
  REVIEW: "bg-violet-500 hover:bg-violet-600",
  DONE: "bg-emerald-500 hover:bg-emerald-600",
};
export const STATUS_HEX: Record<TaskStatus, string> = { TODO: "#94a3b8", IN_PROGRESS: "#f59e0b", REVIEW: "#8b5cf6", DONE: "#10b981" };
export const PRIORITY_PILL: Record<TaskPriority, string> = {
  LOW: "bg-muted text-muted-foreground",
  MEDIUM: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  HIGH: "bg-orange-500/15 text-orange-800 dark:text-orange-200",
  CRITICAL: "bg-rose-500/15 text-rose-800 dark:text-rose-200",
};
export const PRIORITY_HEX: Record<TaskPriority, string> = { LOW: "#94a3b8", MEDIUM: "#38bdf8", HIGH: "#fb923c", CRITICAL: "#f43f5e" };

const AVATAR_GRADIENTS = [
  "from-violet-500 to-indigo-500",
  "from-cyan-500 to-sky-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
  "from-pink-500 to-rose-500",
  "from-blue-500 to-cyan-500",
];
/** Stable colour per person */
export function avatarGradient(id: string | null | undefined) {
  if (!id) return "from-slate-400 to-slate-500";
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

/* ---------- Permissions (same rules on server and in the UI) ----------
 * Role in the tool:  ADMIN   — everything
 *                    MANAGER — edit any task/project, approve members; deletes only what they own
 *                    MEMBER  — create; edit tasks they own, are assigned to or were approved into
 */
const isApproved = (members: Membership[], userId: string) => members.some((m) => m.userId === userId && m.state === "APPROVED");
const isPending = (members: Membership[], userId: string) => members.some((m) => m.userId === userId && m.state === "PENDING");

export function canEditTask(v: Viewer, t: Pick<TaskDTO, "ownerId" | "assigneeId" | "members">) {
  return v.role === "ADMIN" || v.role === "MANAGER" || t.ownerId === v.id || t.assigneeId === v.id || isApproved(t.members, v.id);
}
export function canDeleteTask(v: Viewer, t: Pick<TaskDTO, "ownerId">) {
  return v.role === "ADMIN" || t.ownerId === v.id;
}
export function canApproveTask(v: Viewer, t: Pick<TaskDTO, "ownerId">) {
  return v.role === "ADMIN" || v.role === "MANAGER" || t.ownerId === v.id;
}
export function hasPendingRequest(v: Viewer, members: Membership[]) {
  return isPending(members, v.id);
}
export function canEditProject(v: Viewer, p: Pick<ProjectDTO, "ownerId">) {
  return v.role === "ADMIN" || v.role === "MANAGER" || p.ownerId === v.id;
}
export function canDeleteProject(v: Viewer, p: Pick<ProjectDTO, "ownerId">) {
  return v.role === "ADMIN" || p.ownerId === v.id;
}
export function isProjectMember(v: Viewer, p: Pick<ProjectDTO, "ownerId" | "members">) {
  return p.ownerId === v.id || isApproved(p.members, v.id);
}
/** Được xếp công việc vào dự án: Quản trị / Quản lý, hoặc thành viên của dự án */
export function canUseProject(v: Viewer, p: Pick<ProjectDTO, "ownerId" | "members">) {
  return v.role === "ADMIN" || v.role === "MANAGER" || isProjectMember(v, p);
}

/* ---------- Dates ----------
 * Dates travel as "yyyy-mm-dd" (stored as SQL DATE), so a calendar day never shifts with the timezone.
 */
export const dateKey = (year: number, monthIndex: number, day: number) =>
  `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export const todayKey = () => {
  const now = new Date();
  return dateKey(now.getFullYear(), now.getMonth(), now.getDate());
};

export const keyToDayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

export const dayNumberToKey = (n: number) => {
  const d = new Date(n * 86400000);
  return dateKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** dd/mm/yyyy */
export const formatDate = (key: string | null | undefined) => {
  if (!key) return "";
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
};

/** dd/mm */
export const formatDayMonth = (key: string | null | undefined) => {
  if (!key) return "";
  const [, m, d] = key.split("-");
  return `${d}/${m}`;
};

export const formatTimeline = (start: string | null, end: string | null) => {
  if (start && end) return `${formatDayMonth(start)} – ${formatDayMonth(end)}`;
  if (start) return `Từ ${formatDayMonth(start)}`;
  if (end) return `Đến ${formatDayMonth(end)}`;
  return "";
};

export const durationDays = (start: string | null, end: string | null) =>
  start && end ? keyToDayNumber(end) - keyToDayNumber(start) + 1 : null;

export const isOverdue = (t: Pick<TaskDTO, "dueDate" | "status">) => !!t.dueDate && t.status !== "DONE" && t.dueDate < todayKey();

export const daysUntilDue = (t: Pick<TaskDTO, "dueDate">) => (t.dueDate ? keyToDayNumber(t.dueDate) - keyToDayNumber(todayKey()) : null);

export const MONTH_LABELS = Array.from({ length: 12 }, (_, i) => `Tháng ${i + 1}`);
export const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function formatRelative(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString("vi-VN");
}
