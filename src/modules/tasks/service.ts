import "server-only";
import { z } from "zod";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { getCurrentUser, requireUser } from "@/core/auth/session";
import { canUseProject, type ApiEndpointOption, type PersonDTO, type ProjectDTO, type Snapshot, type TaskDTO, type TasksRole, type Viewer } from "./model";

/** The signed-in account as seen by the tool; throws when it has no access to "Công việc". */
export async function requireViewer(): Promise<Viewer & { workspaceId: string }> {
  const user = await requireUser();
  const role = user.tools.tasks as TasksRole | undefined;
  if (!role) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được cấp quyền dùng tool Công việc");
  return { id: user.id, name: user.name, role, workspaceId: user.workspaceId };
}

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const toDate = (key: string | null | undefined) => (key ? new Date(`${key}T00:00:00.000Z`) : null);

const taskInclude = { members: { select: { userId: true, state: true } }, apiEndpoints: { include: { endpoint: { select: { id: true } } } } } as const;

/** Endpoints visible in Docs for the current account. Public spaces remain selectable without a Docs role. */
export async function loadVisibleApiEndpoints(): Promise<ApiEndpointOption[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const docsRole = user.tools.docs;
  const memberSpaces = docsRole && user.systemRole !== "SUPER_ADMIN"
    ? (await db.spaceMember.findMany({ where: { userId: user.id }, select: { spaceId: true } })).map((m) => m.spaceId)
    : [];
  const endpoints = await db.endpoint.findMany({
    where: {
      published: true,
      // only the Docs projects of the account's own workspace
      group: { version: { space: { workspaceId: user.workspaceId, ...(user.systemRole === "SUPER_ADMIN" || docsRole === "ADMIN" ? {} : { OR: [{ isPublic: true }, ...(docsRole ? [{ id: { in: memberSpaces } }] : [])] }) } } },
    },
    select: { id: true, method: true, path: true, summary: true, slug: true, deprecated: true, changeKind: true, breaking: true, versionLabel: true, changedAt: true, group: { select: { id: true, slug: true, title: true, version: { select: { label: true, space: { select: { id: true, slug: true, title: true } } } } } } },
    orderBy: [{ group: { version: { space: { position: "asc" } } } }, { group: { version: { position: "asc" } } }, { group: { position: "asc" } }, { position: "asc" }],
  });
  return endpoints.map((e) => ({
    id: e.id, method: e.method, path: e.path, summary: e.summary,
    href: `/docs/${e.group.version.space.slug}/api/${e.group.version.label}/${e.group.slug}/${e.slug}`,
    available: true, spaceId: e.group.version.space.id, groupId: e.group.id, space: e.group.version.space.title, version: e.group.version.label, group: e.group.title,
    deprecated: e.deprecated, changeKind: e.changeKind, breaking: e.breaking,
    changeVersion: e.versionLabel, changedAt: e.changedAt?.toISOString() ?? null,
  }));
}

export async function loadSnapshot(): Promise<Snapshot> {
  const { workspaceId } = await requireViewer();
  const [tasks, projects, people, apiEndpoints] = await Promise.all([
    db.task.findMany({ where: { project: { workspaceId } }, include: taskInclude, orderBy: [{ position: "asc" }, { createdAt: "desc" }] }),
    db.taskProject.findMany({ where: { workspaceId }, include: { members: { select: { userId: true, state: true } } }, orderBy: { createdAt: "desc" } }),
    loadPeople(workspaceId),
    loadVisibleApiEndpoints(),
  ]);
  const visibleIds = new Set(apiEndpoints.map((e) => e.id));
  const endpointById = new Map(apiEndpoints.map((e) => [e.id, e]));
  return {
    tasks: tasks.map(
      (t): TaskDTO => ({
        id: t.id,
        topic: t.topic,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        kind: t.kind,
        assigneeId: t.assigneeId,
        dueDate: day(t.dueDate),
        startDate: day(t.startDate),
        endDate: day(t.endDate),
        tags: t.tags,
        position: t.position,
        ownerId: t.ownerId,
        members: t.members,
        apiEndpoints: t.apiEndpoints
          .filter((link) => link.endpointId === null || (link.endpoint && visibleIds.has(link.endpointId)))
          .map((link) => {
            const live = link.endpointId ? endpointById.get(link.endpointId) : undefined;
            return live ?? { id: link.id, method: link.method, path: link.path, summary: link.summary, href: link.href, available: false };
          }),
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
    apiEndpoints,
  };
}

/** Active accounts that may use the tool: Super Admins (as ADMIN) and everyone with a ToolAccess row. */
export async function loadPeople(workspaceId: string): Promise<PersonDTO[]> {
  const users = await db.user.findMany({
    where: { workspaceId, active: true, OR: [{ systemRole: "SUPER_ADMIN" }, { toolAccess: { some: { tool: "tasks" } } }] },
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
export async function assertAssignable(userId: string | null, workspaceId: string) {
  if (!userId) return;
  const ok = await db.user.count({
    where: { id: userId, workspaceId, active: true, OR: [{ systemRole: "SUPER_ADMIN" }, { toolAccess: { some: { tool: "tasks" } } }] },
  });
  if (!ok) throw new AppError("VALIDATION", "Người phụ trách không có quyền dùng tool Công việc", { assigneeId: "Không hợp lệ" });
}

/** Chỉ xếp được công việc vào dự án mình được dùng (xem canUseProject) */
export async function assertProjectUsable(v: Viewer & { workspaceId: string }, projectId: string | undefined) {
  if (!projectId) throw new AppError("VALIDATION", "Chọn dự án cho công việc", { projectId: "Bắt buộc" });
  const p = await db.taskProject.findFirst({ where: { id: projectId, workspaceId: v.workspaceId }, include: { members: { select: { userId: true, state: true } } } });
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
    kind: z.enum(["GENERAL", "CODE", "API"]).default("GENERAL"),
    apiEndpointIds: z
      .array(z.string().max(64))
      .transform((ids) => [...new Set(ids)])
      .pipe(z.array(z.string()).max(200, "Mỗi công việc liên kết tối đa 200 API"))
      .default([]),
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
