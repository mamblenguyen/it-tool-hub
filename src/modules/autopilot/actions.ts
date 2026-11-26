"use server";

import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { run } from "@/core/actions/_util";
import { parseInput } from "@/core/validation";
import { REJECTABLE, DELETABLE, SELECTABLE, projectInputSchema, projectUpdateSchema, taskEditSchema, taskInputSchema, type Snapshot, type TaskDetail } from "./model";
import { WORKER_ROW, loadSnapshot, requireAutopilotAdmin } from "./service";

/*
 * Mọi thao tác kiểm lại quyền ADMIN của Autopilot (việc đã xác nhận sẽ chạy lệnh trên máy worker), ghi nhật ký
 * và trả về ảnh chụp mới để giao diện cập nhật mà không cần gọi thêm.
 */

export async function refreshSnapshot(): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireAutopilotAdmin();
    return loadSnapshot();
  });
}

export async function getTaskDetail(id: string): Promise<ActionResult<TaskDetail>> {
  return run(async () => {
    await requireAutopilotAdmin();
    const t = await db.autopilotTask.findUnique({ where: { id }, select: { log: true, diff: true } });
    if (!t) throw new AppError("NOT_FOUND", "Không tìm thấy công việc");
    return t;
  });
}

/* ---------- dự án ---------- */

export async function addProject(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const data = parseInput(projectInputSchema, input);
    const name = data.name || data.source.replace(/[\\/]+$/, "").split(/[\\/:]/).pop()?.replace(/\.git$/, "") || "Dự án";
    const p = await db.autopilotProject.create({ data: { name, source: data.source } });
    await audit(user.id, "autopilot.project.add", "AutopilotProject", p.id, { source: data.source });
    return loadSnapshot();
  });
}

export async function updateProject(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const d = parseInput(projectUpdateSchema, input);
    const found = await db.autopilotProject.updateMany({
      where: { id: d.id },
      data: { name: d.name, checks: d.checks, setup: d.setup, push: d.push, pr: d.pr, autoScan: d.autoScan },
    });
    if (!found.count) throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
    await audit(user.id, "autopilot.project.update", "AutopilotProject", d.id, { checks: d.checks, setup: d.setup, push: d.push, pr: d.pr });
    return loadSnapshot();
  });
}

export async function deleteProject(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    await db.autopilotProject.deleteMany({ where: { id } });
    await audit(user.id, "autopilot.project.delete", "AutopilotProject", id);
    return loadSnapshot();
  });
}

export async function requestScan(projectId: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireAutopilotAdmin();
    const r = await db.autopilotProject.updateMany({ where: { id: projectId, state: "READY" }, data: { scanRequestedAt: new Date() } });
    if (!r.count) throw new AppError("BAD_REQUEST", "Dự án chưa sẵn sàng (worker chưa kiểm tra xong)");
    // bấm quét ngay thì bỏ tạm dừng
    await db.autopilotWorker.updateMany({ where: { id: WORKER_ROW }, data: { pausedUntil: null } });
    return loadSnapshot();
  });
}

/* ---------- công việc ---------- */

export async function addTask(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const d = parseInput(taskInputSchema, input);
    const project = await db.autopilotProject.findUnique({ where: { id: d.projectId }, select: { id: true } });
    if (!project) throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
    const t = await db.autopilotTask.create({ data: { ...d, status: "todo", source: "user", createdById: user.id } });
    await audit(user.id, "autopilot.task.add", "AutopilotTask", t.id, { title: t.title });
    return loadSnapshot();
  });
}

export async function editTask(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireAutopilotAdmin();
    const d = parseInput(taskEditSchema, input);
    // chỉ sửa được khi chưa giao cho worker
    const r = await db.autopilotTask.updateMany({ where: { id: d.id, status: { in: ["proposed", "todo", "failed", "rejected"] } }, data: { title: d.title, description: d.description, priority: d.priority } });
    if (!r.count) throw new AppError("CONFLICT", "Việc này đã được giao, không sửa được nữa");
    return loadSnapshot();
  });
}

/** Tick + "Xác nhận thực hiện": từ lúc này worker sẽ tự làm hết, không cần ai thao tác thêm. */
export async function approveTasks(ids: string[]): Promise<ActionResult<Snapshot & { approved: number }>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) throw new AppError("BAD_REQUEST", "Hãy chọn từ 1 đến 100 việc");
    const r = await db.autopilotTask.updateMany({
      where: { id: { in: ids.map(String) }, status: { in: [...SELECTABLE] }, project: { state: "READY" } },
      data: { status: "approved", approvedAt: new Date(), result: "", prUrl: "", pushNote: "", finishedAt: null },
    });
    await audit(user.id, "autopilot.task.approve", "AutopilotTask", null, { ids, approved: r.count });
    return { ...(await loadSnapshot()), approved: r.count };
  });
}

export async function rejectTask(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    // việc đang chạy: worker thấy trạng thái "rejected" ở lần đồng bộ kế tiếp rồi tự dừng
    const r = await db.autopilotTask.updateMany({ where: { id, status: { in: [...REJECTABLE] } }, data: { status: "rejected", finishedAt: new Date() } });
    if (!r.count) throw new AppError("CONFLICT", "Không thể từ chối việc này ở trạng thái hiện tại");
    await audit(user.id, "autopilot.task.reject", "AutopilotTask", id);
    return loadSnapshot();
  });
}

export async function markDone(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const r = await db.autopilotTask.updateMany({ where: { id, status: "review" }, data: { status: "done" } });
    if (!r.count) throw new AppError("CONFLICT", "Việc này không ở trạng thái chờ xem");
    await audit(user.id, "autopilot.task.done", "AutopilotTask", id);
    return loadSnapshot();
  });
}

export async function deleteTask(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const r = await db.autopilotTask.deleteMany({ where: { id, status: { in: [...DELETABLE] } } });
    if (!r.count) throw new AppError("CONFLICT", "Không xóa được việc đang chạy hoặc đang chờ");
    await audit(user.id, "autopilot.task.delete", "AutopilotTask", id);
    return loadSnapshot();
  });
}

/* ---------- tạm dừng ---------- */

/** minutes = 0: chạy lại ngay */
export async function setPause(minutes: number): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const m = Number.isFinite(minutes) ? Math.min(Math.max(Math.floor(minutes), 0), 60 * 24 * 7) : 0;
    const pausedUntil = m > 0 ? new Date(Date.now() + m * 60_000) : null;
    await db.autopilotWorker.upsert({ where: { id: WORKER_ROW }, create: { id: WORKER_ROW, pausedUntil }, update: { pausedUntil } });
    await audit(user.id, "autopilot.pause", "AutopilotWorker", WORKER_ROW, { minutes: m });
    return loadSnapshot();
  });
}
