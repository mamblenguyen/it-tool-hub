"use server";

import { z } from "zod";
import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { configNumber, getToolConfig } from "@/core/tool-settings";
import { run } from "@/core/actions/_util";
import { parseInput } from "@/core/validation";
import {
  canApproveTask,
  canDeleteProject,
  canDeleteTask,
  canEditProject,
  canEditTask,
  type ActivityDTO,
  type ActivityFilter,
  type ActivityKind,
  type Snapshot,
  type TaskInput,
  type TaskStatus,
} from "./model";
import { assertAssignable, assertProjectUsable, dateKeySchema, loadSnapshot, loadVisibleApiEndpoints, projectInputSchema, requireViewer, taskInputSchema, toDate } from "./service";
import { diffProject, diffTask, loadActivity, logActivity, type TaskState } from "./activity";

/*
 * Every mutation re-checks the caller's role in the tool and their relation to the record, writes the change history
 * (TaskActivity, shown to users) and the audit log (AuditLog, for administrators), then returns a fresh snapshot so
 * the browser can update without a second request.
 */

// Records of another workspace are "not found": their existence is never revealed.
async function findTask(id: string, workspaceId: string) {
  const t = await db.task.findFirst({ where: { id, project: { workspaceId } }, include: { members: { select: { userId: true, state: true } } } });
  if (!t) throw new AppError("NOT_FOUND", "Không tìm thấy công việc");
  return t;
}

async function findProject(id: string, workspaceId: string) {
  const p = await db.taskProject.findFirst({ where: { id, workspaceId }, include: { members: { select: { userId: true, state: true } } } });
  if (!p) throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
  return p;
}

const forbidden = (msg = "Bạn không có quyền thực hiện thao tác này") => new AppError("FORBIDDEN", msg);
const cannotEdit = () => forbidden("Bạn cần được duyệt tham gia trước khi sửa công việc này");

/** "task.update", or a more specific kind when a single well-known field changed */
function updateKind(fields: string[]): ActivityKind {
  if (fields.length === 1 && fields[0] === "dueDate") return "task.reschedule";
  if (fields.length === 1 && fields[0] === "status") return "task.status";
  return "task.update";
}

async function endpointLinks(ids: string[]) {
  const visible = await loadVisibleApiEndpoints();
  const byId = new Map(visible.map((e) => [e.id, e]));
  const unique = [...new Set(ids)];
  if (unique.some((id) => !byId.has(id))) throw new AppError("FORBIDDEN", "Một API endpoint không tồn tại hoặc bạn không có quyền xem");
  return unique.map((id) => {
    const e = byId.get(id)!;
    return { endpointId: e.id, method: e.method, path: e.path, summary: e.summary, href: e.href };
  });
}

export async function refreshSnapshot(): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireViewer();
    return loadSnapshot();
  });
}

/* ---------- Tasks ---------- */

export async function createTask(raw: TaskInput): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const input = parseInput(taskInputSchema, raw);
    await assertAssignable(input.assigneeId, v.workspaceId);
    await assertProjectUsable(v, input.projectId);
    const projectId = input.projectId!;
    const links = input.kind === "GENERAL" ? [] : await endpointLinks(input.apiEndpointIds);
    const last = await db.task.aggregate({ where: { status: input.status, project: { workspaceId: v.workspaceId } }, _max: { position: true } });
    const task = await db.task.create({
      data: {
        title: input.title, topic: input.topic, description: input.description, status: input.status, priority: input.priority, kind: input.kind, assigneeId: input.assigneeId,
        projectId,
        dueDate: toDate(input.dueDate),
        startDate: toDate(input.startDate),
        endDate: toDate(input.endDate),
        tags: [input.topic],
        position: (last._max.position ?? -1) + 1,
        ownerId: v.id,
        members: { create: { userId: v.id, state: "APPROVED" } },
        apiEndpoints: { create: links },
      },
    });
    const changes = await diffTask(null, task);
    await logActivity({ actorId: v.id, kind: "task.create", subject: task.title, taskId: task.id, projectIds: [task.projectId], changes });
    await audit(v.id, "task.create", "Task", task.id, { title: task.title });
    return loadSnapshot();
  });
}

export async function updateTask(id: string, raw: TaskInput): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (!canEditTask(v, task)) throw cannotEdit();
    const input = parseInput(taskInputSchema, raw);
    if (input.assigneeId !== task.assigneeId) await assertAssignable(input.assigneeId, v.workspaceId);
    const projectId = input.projectId ?? task.projectId;
    if (projectId !== task.projectId) await assertProjectUsable(v, projectId);
    const links = input.kind === "GENERAL" ? [] : await endpointLinks(input.apiEndpointIds);
    const visibleIds = new Set((await loadVisibleApiEndpoints()).map((e) => e.id));
    const updated = await db.$transaction(async (tx) => {
      await tx.taskApiEndpoint.deleteMany({ where: { taskId: id, OR: [{ endpointId: { in: [...visibleIds].filter((endpointId) => !links.some((e) => e.endpointId === endpointId)) } }, ...(input.kind === "GENERAL" ? [{ endpointId: null }] : [])] } });
      for (const link of links) await tx.taskApiEndpoint.upsert({ where: { taskId_endpointId: { taskId: id, endpointId: link.endpointId } }, create: { taskId: id, ...link }, update: link });
      return tx.task.update({
      where: { id },
      data: {
        title: input.title, topic: input.topic, description: input.description, status: input.status, priority: input.priority, kind: input.kind, assigneeId: input.assigneeId,
        projectId,
        dueDate: toDate(input.dueDate),
        startDate: toDate(input.startDate),
        endDate: toDate(input.endDate),
        tags: [input.topic],
      },
      });
    }, { timeout: 30_000 });
    const changes = await diffTask(task, updated);
    if (changes.length) {
      await logActivity({
        actorId: v.id,
        kind: updateKind(changes.map((c) => c.field)),
        subject: updated.title,
        taskId: id,
        projectIds: [task.projectId, updated.projectId],
        changes,
      });
    }
    await audit(v.id, "task.update", "Task", id, { title: input.title, status: input.status });
    return loadSnapshot();
  });
}

/** Calendar drag & drop: only the due date changes. `dueDate` "" removes it. */
export async function rescheduleTask(id: string, dueDate: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (!canEditTask(v, task)) throw cannotEdit();
    const key = dueDate ? parseInput(dateKeySchema, dueDate) : "";
    const updated = await db.task.update({ where: { id }, data: { dueDate: toDate(key) } });
    const changes = await diffTask(task, updated);
    if (changes.length) {
      await logActivity({ actorId: v.id, kind: "task.reschedule", subject: task.title, taskId: id, projectIds: [task.projectId], changes });
      await audit(v.id, "task.reschedule", "Task", id, { title: task.title, dueDate: key || null });
    }
    return loadSnapshot();
  });
}

/**
 * Kanban drag & drop: moves a task to `status` and stores the new order of that column.
 * `orderedIds` is the column after the move (other columns keep their order).
 */
export async function moveTask(id: string, status: TaskStatus, orderedIds: string[]): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (!canEditTask(v, task)) throw cannotEdit();
    if (!["TODO", "IN_PROGRESS", "REVIEW", "DONE"].includes(status)) throw new AppError("VALIDATION", "Trạng thái không hợp lệ");
    const ids = orderedIds.filter((x) => typeof x === "string").slice(0, 2000);
    await db.$transaction([
      db.task.update({ where: { id }, data: { status } }),
      ...ids.map((taskId, position) => db.task.updateMany({ where: { id: taskId, status, project: { workspaceId: v.workspaceId } }, data: { position } })),
    ]);
    if (task.status !== status) {
      const changes = await diffTask(task, { ...(task as TaskState), status });
      await logActivity({ actorId: v.id, kind: "task.status", subject: task.title, taskId: id, projectIds: [task.projectId], changes });
      await audit(v.id, "task.status", "Task", id, { from: task.status, to: status });
    }
    return loadSnapshot();
  });
}

export async function deleteTask(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (!canDeleteTask(v, task)) throw forbidden("Chỉ người tạo công việc hoặc Quản trị mới có thể xóa");
    await db.task.delete({ where: { id } });
    await logActivity({ actorId: v.id, kind: "task.delete", subject: task.title, taskId: id, projectIds: [task.projectId] });
    await audit(v.id, "task.delete", "Task", id, { title: task.title });
    return loadSnapshot();
  });
}

export async function requestTaskAccess(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (canEditTask(v, task)) return loadSnapshot();
    await db.taskMember.upsert({ where: { taskId_userId: { taskId: id, userId: v.id } }, create: { taskId: id, userId: v.id, state: "PENDING" }, update: {} });
    await logActivity({ actorId: v.id, kind: "task.join_request", subject: task.title, taskId: id, projectIds: [task.projectId] });
    await audit(v.id, "task.request_access", "Task", id);
    return loadSnapshot();
  });
}

const memberName = async (userId: string) => (await db.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? "(đã xóa)";

export async function approveTaskAccess(id: string, userId: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const task = await findTask(id, v.workspaceId);
    if (!canApproveTask(v, task)) throw forbidden("Chỉ người tạo, Quản lý hoặc Quản trị mới có thể duyệt");
    const r = await db.taskMember.updateMany({ where: { taskId: id, userId, state: "PENDING" }, data: { state: "APPROVED" } });
    if (r.count === 0) throw new AppError("BAD_REQUEST", "Người dùng này không có yêu cầu đang chờ");
    const changes = [{ field: "member", label: "Thành viên", from: "", to: await memberName(userId) }];
    await logActivity({ actorId: v.id, kind: "task.join_approve", subject: task.title, taskId: id, projectIds: [task.projectId], changes });
    await audit(v.id, "task.approve_access", "Task", id, { userId });
    return loadSnapshot();
  });
}

/* ---------- Projects ---------- */

export async function createProject(raw: { name: string; description: string }): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const input = parseInput(projectInputSchema, raw);
    const limit = configNumber(await getToolConfig("tasks"), "TASKS_MAX_PROJECTS_PER_USER");
    if (limit > 0 && v.role !== "ADMIN" && (await db.taskProject.count({ where: { ownerId: v.id } })) >= limit) {
      throw new AppError("VALIDATION", `Mỗi người được tạo tối đa ${limit} dự án. Hãy lưu trữ / xoá dự án cũ hoặc nhờ Quản trị viên.`);
    }
    const p = await db.taskProject.create({ data: { ...input, workspaceId: v.workspaceId, ownerId: v.id, members: { create: { userId: v.id, state: "APPROVED" } } } });
    await logActivity({ actorId: v.id, kind: "project.create", subject: p.name, projectIds: [p.id], changes: diffProject(null, p) });
    await audit(v.id, "taskProject.create", "TaskProject", p.id, { name: p.name });
    return loadSnapshot();
  });
}

export async function updateProject(id: string, raw: { name: string; description: string; status: string }): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const p = await findProject(id, v.workspaceId);
    if (!canEditProject(v, p)) throw forbidden();
    const input = parseInput(projectInputSchema, raw);
    const updated = await db.taskProject.update({ where: { id }, data: input });
    const changes = diffProject(p, updated);
    if (changes.length) await logActivity({ actorId: v.id, kind: "project.update", subject: updated.name, projectIds: [id], changes });
    await audit(v.id, "taskProject.update", "TaskProject", id, input);
    return loadSnapshot();
  });
}

export async function deleteProject(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const p = await findProject(id, v.workspaceId);
    if (!canDeleteProject(v, p)) throw forbidden("Chỉ chủ dự án hoặc Quản trị mới có thể xóa");
    // every task belongs to a project: refuse while tasks remain (the database refuses too, ON DELETE RESTRICT)
    const remaining = await db.task.count({ where: { projectId: id } });
    if (remaining) throw new AppError("CONFLICT", `Dự án còn ${remaining} công việc. Hãy chuyển các công việc sang dự án khác hoặc xóa chúng trước.`);
    // its history is removed with it (see TaskActivity.project)
    await db.taskProject.delete({ where: { id } });
    await audit(v.id, "taskProject.delete", "TaskProject", id, { name: p.name });
    return loadSnapshot();
  });
}

export async function requestProjectAccess(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const p = await findProject(id, v.workspaceId);
    if (p.ownerId === v.id) return loadSnapshot();
    await db.taskProjectMember.upsert({ where: { projectId_userId: { projectId: id, userId: v.id } }, create: { projectId: id, userId: v.id, state: "PENDING" }, update: {} });
    await logActivity({ actorId: v.id, kind: "project.join_request", subject: p.name, projectIds: [id] });
    await audit(v.id, "taskProject.request_access", "TaskProject", id);
    return loadSnapshot();
  });
}

export async function approveProjectAccess(id: string, userId: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const v = await requireViewer();
    const p = await findProject(id, v.workspaceId);
    if (!canEditProject(v, p)) throw forbidden("Chỉ chủ dự án, Quản lý hoặc Quản trị mới có thể duyệt");
    const r = await db.taskProjectMember.updateMany({ where: { projectId: id, userId, state: "PENDING" }, data: { state: "APPROVED" } });
    if (r.count === 0) throw new AppError("BAD_REQUEST", "Người dùng này không có yêu cầu đang chờ");
    const changes = [{ field: "member", label: "Thành viên", from: "", to: await memberName(userId) }];
    await logActivity({ actorId: v.id, kind: "project.join_approve", subject: p.name, projectIds: [id], changes });
    await audit(v.id, "taskProject.approve_access", "TaskProject", id, { userId });
    return loadSnapshot();
  });
}

/* ---------- History ---------- */

const activityFilterSchema = z.object({
  projectId: z.string().max(64).optional(),
  taskId: z.string().max(64).optional(),
  actorId: z.string().max(64).optional(),
  scope: z.enum(["task", "project"]).optional(),
  before: z.iso.datetime().optional(),
});

export async function getActivity(filter: ActivityFilter): Promise<ActionResult<{ items: ActivityDTO[]; more: boolean }>> {
  return run(async () => {
    const v = await requireViewer();
    return loadActivity(parseInput(activityFilterSchema, filter), v.workspaceId);
  });
}
