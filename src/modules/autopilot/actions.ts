"use server";

import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { run } from "@/core/actions/_util";
import { parseInput } from "@/core/validation";
import { REJECTABLE, DELETABLE, SELECTABLE, accountInputSchema, accountUpdateSchema, projectInputSchema, projectUpdateSchema, taskEditSchema, taskInputSchema, type Snapshot, type TaskDetail } from "./model";
import { encryptSecret } from "./crypto";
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

/** Dự án chỉ được gắn với tài khoản GitHub có thật */
async function assertGithubAccount(id: string) {
  const a = await db.autopilotAccount.findUnique({ where: { id }, select: { kind: true } });
  if (a?.kind !== "github") throw new AppError("VALIDATION", "Tài khoản GitHub không tồn tại", { githubAccountId: "Chọn một tài khoản GitHub" });
}

/* ---------- dự án ---------- */

export async function addProject(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const data = parseInput(projectInputSchema, input);
    const name = data.name || data.source.replace(/[\\/]+$/, "").split(/[\\/:]/).pop()?.replace(/\.git$/, "") || "Dự án";
    if (data.githubAccountId) await assertGithubAccount(data.githubAccountId);
    const p = await db.autopilotProject.create({ data: { name, source: data.source, githubAccountId: data.githubAccountId } });
    await audit(user.id, "autopilot.project.add", "AutopilotProject", p.id, { source: data.source });
    return loadSnapshot();
  });
}

export async function updateProject(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const d = parseInput(projectUpdateSchema, input);
    if (d.githubAccountId) await assertGithubAccount(d.githubAccountId);
    const found = await db.autopilotProject.updateMany({
      where: { id: d.id },
      data: { name: d.name, checks: d.checks, setup: d.setup, push: d.push, pr: d.pr, autoScan: d.autoScan, githubAccountId: d.githubAccountId },
    });
    if (!found.count) throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
    await audit(user.id, "autopilot.project.update", "AutopilotProject", d.id, { checks: d.checks, setup: d.setup, push: d.push, pr: d.pr, githubAccountId: d.githubAccountId });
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

/* ---------- tài khoản Claude / GitHub ---------- */

export async function addAccount(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const d = parseInput(accountInputSchema, input);
    let secretEnc: string;
    try {
      secretEnc = encryptSecret(d.secret);
    } catch (e) {
      throw new AppError("BAD_REQUEST", e instanceof Error ? e.message : "Không mã hóa được token");
    }
    const last = await db.autopilotAccount.aggregate({ where: { kind: d.kind }, _max: { priority: true } });
    const a = await db.autopilotAccount.create({
      data: { kind: d.kind, label: d.label, secretEnc, hint: d.secret.slice(-4), priority: (last._max.priority ?? 0) + 10, createdById: user.id },
    });
    // không ghi token vào nhật ký
    await audit(user.id, "autopilot.account.add", "AutopilotAccount", a.id, { kind: d.kind, label: d.label });
    return loadSnapshot();
  });
}

export async function updateAccount(input: unknown): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    const d = parseInput(accountUpdateSchema, input);
    const r = await db.autopilotAccount.updateMany({ where: { id: d.id }, data: { label: d.label, enabled: d.enabled, priority: d.priority } });
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy tài khoản");
    await audit(user.id, "autopilot.account.update", "AutopilotAccount", d.id, { enabled: d.enabled, priority: d.priority });
    return loadSnapshot();
  });
}

/** Đổi thứ tự ưu tiên: tài khoản ở trên được dùng trước */
export async function moveAccount(id: string, dir: "up" | "down"): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireAutopilotAdmin();
    const me = await db.autopilotAccount.findUnique({ where: { id }, select: { kind: true } });
    if (!me) throw new AppError("NOT_FOUND", "Không tìm thấy tài khoản");
    const list = await db.autopilotAccount.findMany({ where: { kind: me.kind }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const i = list.findIndex((a) => a.id === id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
    // đánh số lại 10, 20, 30… để thứ tự luôn rõ ràng kể cả khi trước đó trùng số
    await db.$transaction(list.map((a, n) => db.autopilotAccount.update({ where: { id: a.id }, data: { priority: (n + 1) * 10 } })));
    return loadSnapshot();
  });
}

/** Yêu cầu worker kiểm tra lại token (vd. sau khi hết hạn mức hoặc vừa sửa trên Claude/GitHub) */
export async function recheckAccount(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    await requireAutopilotAdmin();
    const r = await db.autopilotAccount.updateMany({ where: { id }, data: { status: "pending", lastError: "", limitedUntil: null } });
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy tài khoản");
    return loadSnapshot();
  });
}

export async function deleteAccount(id: string): Promise<ActionResult<Snapshot>> {
  return run(async () => {
    const user = await requireAutopilotAdmin();
    // dự án đang dùng tài khoản GitHub này tự quay về đăng nhập sẵn có trên máy worker (onDelete: SetNull)
    await db.autopilotAccount.deleteMany({ where: { id } });
    await audit(user.id, "autopilot.account.delete", "AutopilotAccount", id);
    return loadSnapshot();
  });
}
