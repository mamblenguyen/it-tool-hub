import "server-only";
import { db } from "@/core/db";
import type { HubUser } from "@/core/auth/session";
import { STATE_ROW } from "@/modules/news/service";
import { WORKER_ONLINE_MS } from "@/modules/autopilot/model";
import { STATUS_ORDER, type TaskPriority, type TaskStatus } from "@/modules/tasks/model";

/** Số liệu cho trang chủ. Mỗi khối chỉ được nạp khi tài khoản có quyền tương ứng; khối không có quyền là null. */
export type DashboardData = {
  tasks: null | {
    counts: Record<TaskStatus, number>;
    total: number;
    overdue: number;
    dueSoon: number;
    criticalOpen: number;
    /** số hoạt động mỗi ngày trong 98 ngày gần nhất (cũ → mới), dùng cho bản đồ nhiệt */
    heat: { key: string; n: number }[];
    /** số việc hoàn thành mỗi ngày trong 7 ngày gần nhất (cũ → mới) */
    doneByDay: { key: string; n: number }[];
    mine: { id: string; title: string; status: TaskStatus; priority: TaskPriority; dueDate: string | null; project: string }[];
    projects: { id: string; name: string; status: string; total: number; done: number }[];
    activity: { id: string; actor: string; kind: string; subject: string; at: string }[];
  };
  system: null | {
    dbMs: number | null;
    users: number;
    audit24h: number;
    audit: { id: string; who: string; tool: string; action: string; at: string }[];
  };
  autopilot: null | { online: boolean; seenAt: string | null; paused: boolean; version: string; running: number; waiting: number };
  news: null | { date: string | null; items: { id: string; title: string; sourceCount: number; publisher: string }[]; lastRunAt: string | null };
};

const DAY = 86_400_000;
const vnKey = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);

async function loadTasks(user: HubUser): Promise<DashboardData["tasks"]> {
  const todayKey = vnKey(Date.now());
  const today = new Date(`${todayKey}T00:00:00.000Z`);
  const soon = new Date(today.getTime() + 7 * DAY);
  const weekAgo = new Date(Date.now() - 7 * DAY);
  const [byStatus, overdue, dueSoon, criticalOpen, heatRows, doneRecent, mine, projects, perProject, activity] = await Promise.all([
    db.task.groupBy({ by: ["status"], _count: { _all: true } }),
    db.task.count({ where: { status: { not: "DONE" }, dueDate: { lt: today } } }),
    db.task.count({ where: { status: { not: "DONE" }, dueDate: { gte: today, lte: soon } } }),
    db.task.count({ where: { status: { not: "DONE" }, priority: "CRITICAL" } }),
    db.taskActivity.findMany({ where: { createdAt: { gte: new Date(Date.now() - 98 * DAY) } }, select: { createdAt: true } }),
    db.task.findMany({ where: { status: "DONE", updatedAt: { gte: weekAgo } }, select: { updatedAt: true } }),
    db.task.findMany({
      where: { assigneeId: user.id, status: { not: "DONE" } },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 6,
      select: { id: true, title: true, status: true, priority: true, dueDate: true, project: { select: { name: true } } },
    }),
    db.taskProject.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { id: true, name: true, status: true } }),
    db.task.groupBy({ by: ["projectId", "status"], _count: { _all: true } }),
    db.taskActivity.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true } } } }),
  ]);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<TaskStatus, number>;
  for (const r of byStatus) counts[r.status] = r._count._all;
  const days = Array.from({ length: 7 }, (_, i) => vnKey(Date.now() - (6 - i) * DAY));
  const doneByDay = days.map((key) => ({ key, n: doneRecent.filter((t) => vnKey(t.updatedAt.getTime()) === key).length }));
  const heatCount = new Map<string, number>();
  for (const r of heatRows) heatCount.set(vnKey(r.createdAt.getTime()), (heatCount.get(vnKey(r.createdAt.getTime())) ?? 0) + 1);
  const heat = Array.from({ length: 98 }, (_, i) => { const key = vnKey(Date.now() - (97 - i) * DAY); return { key, n: heatCount.get(key) ?? 0 }; });
  const tally = new Map<string, { total: number; done: number }>();
  for (const r of perProject) {
    const e = tally.get(r.projectId) ?? { total: 0, done: 0 };
    e.total += r._count._all;
    if (r.status === "DONE") e.done += r._count._all;
    tally.set(r.projectId, e);
  }
  return {
    counts,
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    overdue,
    dueSoon,
    criticalOpen,
    heat,
    doneByDay,
    mine: mine.map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null, project: t.project.name })),
    projects: projects.map((p) => ({ id: p.id, name: p.name, status: p.status, ...(tally.get(p.id) ?? { total: 0, done: 0 }) })),
    activity: activity.map((a) => ({ id: a.id, actor: a.actor?.name ?? "Hệ thống", kind: a.kind, subject: a.subject, at: a.createdAt.toISOString() })),
  };
}

async function loadSystem(): Promise<DashboardData["system"]> {
  const t0 = performance.now();
  let dbMs: number | null = null;
  try {
    await db.$queryRaw`SELECT 1`;
    dbMs = Math.round(performance.now() - t0);
  } catch {
    dbMs = null;
  }
  const [users, audit24h, audit] = await Promise.all([
    db.user.count({ where: { active: true } }),
    db.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - DAY) } } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { name: true } } } }),
  ]);
  return { dbMs, users, audit24h, audit: audit.map((a) => ({ id: a.id, who: a.user?.name ?? "hệ thống", tool: a.tool, action: a.action, at: a.createdAt.toISOString() })) };
}

async function loadAutopilot(): Promise<DashboardData["autopilot"]> {
  const [w, running, waiting] = await Promise.all([
    db.autopilotWorker.findUnique({ where: { id: "main" } }),
    db.autopilotTask.count({ where: { status: "running" } }),
    db.autopilotTask.count({ where: { status: { in: ["approved", "review"] } } }),
  ]);
  return {
    online: !!w?.seenAt && Date.now() - w.seenAt.getTime() < WORKER_ONLINE_MS,
    seenAt: w?.seenAt?.toISOString() ?? null,
    paused: !!w?.pausedUntil && w.pausedUntil.getTime() > Date.now(),
    version: w?.version ?? "",
    running,
    waiting,
  };
}

async function loadNewsBrief(): Promise<DashboardData["news"]> {
  const [latest, state] = await Promise.all([
    db.newsItem.findFirst({ orderBy: { date: "desc" }, select: { date: true } }),
    db.newsState.findUnique({ where: { id: STATE_ROW }, select: { lastRunAt: true } }),
  ]);
  if (!latest) return { date: null, items: [], lastRunAt: state?.lastRunAt?.toISOString() ?? null };
  const rows = await db.newsItem.findMany({ where: { date: latest.date }, orderBy: [{ sourceCount: "desc" }, { rank: "asc" }], take: 5 });
  return {
    date: latest.date,
    lastRunAt: state?.lastRunAt?.toISOString() ?? null,
    items: rows.map((r) => {
      const first = Array.isArray(r.sources) ? (r.sources[0] as { publisher?: unknown } | undefined) : undefined;
      return { id: r.id, title: r.title, sourceCount: r.sourceCount, publisher: typeof first?.publisher === "string" ? first.publisher : "" };
    }),
  };
}

export async function loadDashboard(user: HubUser): Promise<DashboardData> {
  const [tasks, system, autopilot, news] = await Promise.all([
    user.tools.tasks ? loadTasks(user) : null,
    user.systemRole === "SUPER_ADMIN" ? loadSystem() : null,
    user.tools.autopilot ? loadAutopilot() : null,
    user.tools.news ? loadNewsBrief() : null,
  ]);
  return { tasks, system, autopilot, news };
}
