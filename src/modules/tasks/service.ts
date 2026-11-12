import "server-only";
import { z } from "zod";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { requireUser } from "@/core/auth/session";
import { canUseProject, type PersonDTO, type ProjectDTO, type Snapshot, type TaskDTO, type TasksRole, type Viewer } from "./model";

/** The signed-in account as seen by the tool; throws when it has no access to "Công việc". */
export async function requireViewer(): Promise<Viewer> {
  const user = await requireUser();
  const role = user.tools.tasks as TasksRole | undefined;
  if (!role) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được cấp quyền dùng tool Công việc");
  return { id: user.id, name: user.name, role };
}

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const toDate = (key: string | null | undefined) => (key ? new Date(`${key}T00:00:00.000Z`) : null);

const taskInclude = { members: { select: { userId: true, state: true } } } as const;

export async function loadSnapshot(): Promise<Snapshot> {
  const [tasks, projects, people] = await Promise.all([
    db.task.findMany({ include: taskInclude, orderBy: [{ position: "asc" }, { createdAt: "desc" }] }),
    db.taskProject.findMany({ include: { members: { select: { userId: true, state: true } } }, orderBy: { createdAt: "desc" } }),
    loadPeople(),
  ]);
  return {
    tasks: tasks.map(
      (t): TaskDTO => ({
        id: t.id,
        topic: t.topic,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        assigneeId: t.assigneeId,
        dueDate: day(t.dueDate),
        startDate: day(t.startDate),
        endDate: day(t.endDate),
        tags: t.tags,
        position: t.position,
        ownerId: t.ownerId,
        members: t.members,
        projectId: t.projectId,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      }),
    ),
    projects: projects.map(
      (p): ProjectDTO => ({
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        ownerId: p.ownerId,
        members: p.members,
        createdAt: p.createdAt.toISOString(),
      }),
    ),
    people,
  };
}

/** Active accounts that may use the tool: Super Admins (as ADMIN) and everyone with a ToolAccess row. */
export async function loadPeople(): Promise<PersonDTO[]> {
  const users = await db.user.findMany({
    where: { active: true, OR: [{ systemRole: "SUPER_ADMIN" }, { toolAccess: { some: { tool: "tasks" } } }] },
    select: { id: true, name: true, email: true, systemRole: true, toolAccess: { where: { tool: "tasks" }, select: { role: true } } },
    orderBy: { name: "asc" },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: (u.systemRole === "SUPER_ADMIN" ? "ADMIN" : u.toolAccess[0]?.role ?? "MEMBER") as TasksRole,
  }));
}

/** An assignee must be an active account with access to the tool. */
export async function assertAssignable(userId: string | null) {
  if (!userId) return;
  const ok = await db.user.count({
    where: { id: userId, active: true, OR: [{ systemRole: "SUPER_ADMIN" }, { toolAccess: { some: { tool: "tasks" } } }] },
  });
  if (!ok) throw new AppError("VALIDATION", "Người phụ trách không có quyền dùng tool Công việc", { assigneeId: "Không hợp lệ" });
}

/** Chỉ xếp được công việc vào dự án mình được dùng (xem canUseProject) */
export async function assertProjectUsable(v: Viewer, projectId: string | undefined) {
  if (!projectId) throw new AppError("VALIDATION", "Chọn dự án cho công việc", { projectId: "Bắt buộc" });
  const p = await db.taskProject.findUnique({ where: { id: projectId }, include: { members: { select: { userId: true, state: true } } } });
  if (!p) throw new AppError("VALIDATION", "Dự án không tồn tại", { projectId: "Không hợp lệ" });
  if (!canUseProject(v, p)) throw new AppError("FORBIDDEN", "Bạn cần là thành viên của dự án để xếp công việc vào đó");
}

export const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ");

const dateField = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Ngày không hợp lệ")
  .default("");

export const taskInputSchema = z
  .object({
    title: z.string().trim().min(1, "Nhập tên công việc").max(200),
    topic: z.string().trim().max(60).transform((v) => v || "Chung"),
    description: z.string().max(10_000).default(""),
    status: z.enum(["TODO", "IN_PROGRESS", "REVIEW", "DONE"]),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
    assigneeId: z.string().max(64).nullable().transform((v) => v || null),
    dueDate: dateField,
    startDate: dateField,
    endDate: dateField,
    /** bắt buộc khi tạo (kiểm ở createTask); khi sửa, undefined = giữ nguyên */
    projectId: z.string().min(1, "Chọn dự án cho công việc").max(64).optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ["endDate"], message: "Ngày kết thúc phải sau ngày bắt đầu" });

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên dự án").max(120),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["ACTIVE", "PLANNING", "ON_HOLD"]).default("ACTIVE"),
});
