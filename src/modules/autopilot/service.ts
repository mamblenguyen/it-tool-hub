import "server-only";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { requireUser, toolRole, type HubUser } from "@/core/auth/session";
import { WORKER_ONLINE_MS, isStatus, type AutopilotPriority, type ProjectDTO, type ReportDTO, type Snapshot, type TaskDTO } from "./model";

export const WORKER_ROW = "main";

/** Autopilot cho chạy lệnh trên máy worker, nên chỉ vai trò ADMIN mới được thao tác. */
export async function requireAutopilotAdmin(): Promise<HubUser> {
  const user = await requireUser();
  if (toolRole(user, "autopilot") !== "ADMIN") throw new AppError("FORBIDDEN", "Bạn không có quyền điều khiển Autopilot");
  return user;
}

export async function loadSnapshot(): Promise<Snapshot> {
  const [projects, tasks, reports, worker] = await Promise.all([
    db.autopilotProject.findMany({ orderBy: { createdAt: "asc" } }),
    db.autopilotTask.findMany({
      orderBy: { updatedAt: "desc" },
      take: 300,
      // log và diff có thể rất dài: chỉ tải khi người dùng mở chi tiết
      omit: { log: true, diff: true },
    }),
    db.autopilotReport.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    db.autopilotWorker.findUnique({ where: { id: WORKER_ROW } }),
  ]);

  const now = Date.now();
  return {
    projects: projects.map<ProjectDTO>((p) => ({
      id: p.id,
      name: p.name,
      source: p.source,
      path: p.path,
      state: p.state as ProjectDTO["state"],
      error: p.error,
      baseBranch: p.baseBranch,
      checks: p.checks,
      setup: p.setup,
      push: p.push,
      pr: p.pr,
      autoScan: p.autoScan,
      lastScanDate: p.lastScanDate,
      scanPending: !!p.scanRequestedAt,
    })),
    tasks: tasks.map<TaskDTO>((t) => ({
      id: t.id,
      projectId: t.projectId,
      title: t.title,
      description: t.description,
      priority: (["high", "medium", "low"].includes(t.priority) ? t.priority : "medium") as AutopilotPriority,
      status: isStatus(t.status) ? t.status : "todo",
      source: t.source === "ai" ? "ai" : "user",
      branch: t.branch,
      result: t.result,
      stat: t.stat,
      prUrl: t.prUrl,
      pushNote: t.pushNote,
      attempts: t.attempts,
      updatedAt: t.updatedAt.toISOString(),
    })),
    reports: reports.map<ReportDTO>((r) => ({ id: r.id, projectId: r.projectId, text: r.text, added: r.added, createdAt: r.createdAt.toISOString() })),
    worker: {
      online: !!worker?.seenAt && now - worker.seenAt.getTime() < WORKER_ONLINE_MS,
      seenAt: worker?.seenAt?.toISOString() ?? null,
      pausedUntil: worker?.pausedUntil && worker.pausedUntil.getTime() > now ? worker.pausedUntil.toISOString() : null,
    },
  };
}
