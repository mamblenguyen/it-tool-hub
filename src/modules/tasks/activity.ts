import "server-only";
import { db, type Tx } from "@/core/db";
import type { Prisma } from "@/generated/prisma/client";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  STATUS_LABELS,
  UNASSIGNED_LABEL,
  formatDate,
  type ActivityChange,
  type ActivityDTO,
  type ActivityFilter,
  type ActivityKind,
  type ProjectStatus,
  type TaskPriority,
  type TaskStatus,
} from "./model";

/*
 * Lịch sử thay đổi của tool Công việc. Giá trị được định dạng (tên người, tên dự án, ngày dd/mm/yyyy) ngay lúc ghi,
 * nên lịch sử vẫn đúng sau khi người / dự án / công việc bị đổi tên hoặc xóa.
 */

const day = (d: Date | string | null | undefined) => (!d ? "" : typeof d === "string" ? d : d.toISOString().slice(0, 10));

/** Trạng thái công việc dùng để so sánh trước / sau */
export type TaskState = {
  title: string;
  topic: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  projectId: string | null;
  dueDate: Date | string | null;
  startDate: Date | string | null;
  endDate: Date | string | null;
};

async function names(userIds: (string | null)[], projectIds: (string | null)[]) {
  const uids = [...new Set(userIds.filter((x): x is string => !!x))];
  const pids = [...new Set(projectIds.filter((x): x is string => !!x))];
  const [users, projects] = await Promise.all([
    uids.length ? db.user.findMany({ where: { id: { in: uids } }, select: { id: true, name: true } }) : [],
    pids.length ? db.taskProject.findMany({ where: { id: { in: pids } }, select: { id: true, name: true } }) : [],
  ]);
  const u = new Map(users.map((x) => [x.id, x.name]));
  const p = new Map(projects.map((x) => [x.id, x.name]));
  return { user: (id: string | null) => (id ? u.get(id) ?? "(đã xóa)" : UNASSIGNED_LABEL), project: (id: string | null) => (id ? p.get(id) ?? "(đã xóa)" : "") };
}

const short = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** Các trường khác nhau giữa hai trạng thái của một công việc. `before = null`: công việc mới tạo. */
export async function diffTask(before: TaskState | null, after: TaskState): Promise<ActivityChange[]> {
  const n = await names([before?.assigneeId ?? null, after.assigneeId], [before?.projectId ?? null, after.projectId]);
  const fields: [keyof TaskState, string, (s: TaskState) => string][] = [
    ["title", "Tên", (s) => s.title],
    ["projectId", "Dự án", (s) => n.project(s.projectId)],
    ["status", "Trạng thái", (s) => STATUS_LABELS[s.status]],
    ["assigneeId", "Phụ trách", (s) => n.user(s.assigneeId)],
    ["dueDate", "Hạn chót", (s) => formatDate(day(s.dueDate))],
    ["startDate", "Bắt đầu", (s) => formatDate(day(s.startDate))],
    ["endDate", "Kết thúc", (s) => formatDate(day(s.endDate))],
    ["priority", "Ưu tiên", (s) => PRIORITY_LABELS[s.priority]],
    ["topic", "Chủ đề", (s) => s.topic],
    ["description", "Ghi chú", (s) => short(s.description)],
  ];
  const out: ActivityChange[] = [];
  for (const [field, label, show] of fields) {
    const to = show(after);
    const from = before ? show(before) : "";
    if (from !== to && (before || to)) out.push({ field, label, from, to });
  }
  return out;
}

export type ProjectState = { name: string; description: string; status: ProjectStatus };

export function diffProject(before: ProjectState | null, after: ProjectState): ActivityChange[] {
  const fields: [keyof ProjectState, string, (s: ProjectState) => string][] = [
    ["name", "Tên", (s) => s.name],
    ["status", "Trạng thái", (s) => PROJECT_STATUS_LABELS[s.status]],
    ["description", "Mô tả", (s) => short(s.description)],
  ];
  return fields
    .map(([field, label, show]) => ({ field, label, from: before ? show(before) : "", to: show(after) }))
    .filter((c) => c.from !== c.to && (before || c.to));
}

/**
 * Ghi một dòng lịch sử. `projectIds`: mọi dự án liên quan (vd. công việc chuyển từ dự án A sang B → ghi vào cả hai),
 * rỗng / null = công việc không thuộc dự án nào.
 */
export async function logActivity(
  entry: { actorId: string; kind: ActivityKind; subject: string; taskId?: string | null; projectIds?: (string | null)[]; changes?: ActivityChange[] },
  client: Tx | typeof db = db,
) {
  const projects = [...new Set((entry.projectIds ?? []).filter((x): x is string => !!x))];
  const base = {
    actorId: entry.actorId,
    kind: entry.kind,
    subject: entry.subject.slice(0, 200),
    taskId: entry.taskId ?? null,
    changes: entry.changes?.length ? (entry.changes as unknown as Prisma.InputJsonValue) : undefined,
  };
  await client.taskActivity.createMany({ data: projects.length ? projects.map((projectId) => ({ ...base, projectId })) : [{ ...base, projectId: null }] });
}

export const ACTIVITY_PAGE = 30;

/** History visible to a workspace. Old rows without a project can only belong to the internal workspace. */
export function activityScope(workspaceId: string): Prisma.TaskActivityWhereInput {
  const own = { project: { workspaceId } };
  return workspaceId === INTERNAL_WORKSPACE_ID ? { OR: [own, { projectId: null }] } : own;
}

/** Lịch sử mới nhất trước; phân trang bằng `before` (ISO của dòng cuối trang trước). */
export async function loadActivity(filter: ActivityFilter, workspaceId: string): Promise<{ items: ActivityDTO[]; more: boolean }> {
  const where: Prisma.TaskActivityWhereInput = { AND: [activityScope(workspaceId)] };
  if (filter.projectId === "none") where.projectId = null;
  else if (filter.projectId) where.projectId = filter.projectId;
  if (filter.taskId) where.taskId = filter.taskId;
  if (filter.actorId) where.actorId = filter.actorId;
  if (filter.scope) where.kind = { startsWith: `${filter.scope}.` };
  if (filter.before) where.createdAt = { lt: new Date(filter.before) };

  const rows = await db.taskActivity.findMany({
    where,
    include: { actor: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ACTIVITY_PAGE + 1,
  });
  // A task moved between projects is logged once per project; when not filtering by project, show it once.
  const seen = new Set<string>();
  const items: ActivityDTO[] = [];
  for (const r of rows.slice(0, ACTIVITY_PAGE)) {
    const dedupeKey = `${r.taskId ?? r.projectId}|${r.kind}|${r.createdAt.toISOString()}|${r.actorId}`;
    if (!filter.projectId && r.taskId && seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    items.push({
      id: r.id,
      kind: r.kind as ActivityKind,
      subject: r.subject,
      taskId: r.taskId,
      projectId: r.projectId,
      actorId: r.actorId,
      actorName: r.actor?.name ?? null,
      changes: Array.isArray(r.changes) ? (r.changes as unknown as ActivityChange[]) : [],
      createdAt: r.createdAt.toISOString(),
    });
  }
  return { items, more: rows.length > ACTIVITY_PAGE };
}
