/**
 * Copies users, projects and tasks from the OurTask MongoDB into the Hub database (tool "Công việc").
 *
 *   SOURCE_OURTASK_MONGODB_URI="mongodb+srv://..." SOURCE_OURTASK_DB_NAME="ourtask" \
 *     npm run migrate:tasks -- [--dry-run] [--super-admins=a@x.vn]
 *   (or --fixture=data.json with {"users":[],"projects":[],"tasks":[]} shaped like the Mongo documents, for testing)
 *
 * - MongoDB is only READ (find); OurTask keeps working unchanged.
 * - Accounts are matched by email; new ones keep their bcrypt password (upgraded to scrypt at first sign-in).
 *   OurTask roles admin / manager / member become the role in the Tasks tool. NOTE: OurTask let anyone register
 *   as "admin", so review the list printed at the end and adjust roles in /admin/users.
 * - OurTask stored the assignee as a plain name. It is matched (case-insensitively) to a Hub account with that
 *   name; when there is no match the task stays unassigned and the old name is kept in its notes.
 * - Safe to run again: records are recognised by their MongoDB _id (legacyId) and skipped.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { MongoClient, type Document as MongoDoc } from "mongodb";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { GENERAL_PROJECT_ID } from "../../src/modules/tasks/model";
import { databaseUrl, pgConfig } from "../../src/core/db-config";

const DRY = process.argv.includes("--dry-run");
const SUPER = new Set(
  (process.argv.find((a) => a.startsWith("--super-admins="))?.split("=")[1] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
const mongoUri = process.env.SOURCE_OURTASK_MONGODB_URI;
const mongoDb = process.env.SOURCE_OURTASK_DB_NAME || "ourtask";
const FIXTURE = process.argv.find((a) => a.startsWith("--fixture="))?.split("=")[1];
if (!mongoUri && !FIXTURE) throw new Error("Thiếu SOURCE_OURTASK_MONGODB_URI (chuỗi kết nối MongoDB của OurTask).");
if (!databaseUrl()) throw new Error("Thiếu DATABASE_URL (database của Hub).");

const STATUS: Record<string, "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE"> = { todo: "TODO", "in-progress": "IN_PROGRESS", review: "REVIEW", done: "DONE" };
const PRIORITY: Record<string, "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"> = { Low: "LOW", Medium: "MEDIUM", High: "HIGH", Critical: "CRITICAL" };
const PROJECT_STATUS: Record<string, "ACTIVE" | "PLANNING" | "ON_HOLD"> = { Active: "ACTIVE", Planning: "PLANNING", "On hold": "ON_HOLD" };
const ROLE: Record<string, string> = { admin: "ADMIN", manager: "MANAGER", member: "MEMBER" };

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
/** OurTask dates were saved as UTC midnight of the picked day */
const day = (v: unknown) => {
  if (!v) return null;
  const d = new Date(v as string);
  return Number.isNaN(d.getTime()) ? null : new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
};
const date = (v: unknown) => (v ? new Date(v as string) : new Date());

class DryRunRollback extends Error {}

async function main() {
  const mongo = FIXTURE ? null : new MongoClient(mongoUri!, { readPreference: "secondaryPreferred" });
  const db = new PrismaClient({ adapter: new PrismaPg({ ...pgConfig(databaseUrl()), max: 2 }) });
  let users: MongoDoc[], projects: MongoDoc[], tasks: MongoDoc[];
  if (mongo) {
    await mongo.connect();
    const m = mongo.db(mongoDb);
    console.log(`${DRY ? "[THỬ — không ghi gì] " : ""}Chuyển dữ liệu OurTask (MongoDB "${mongoDb}") → Hub`);
    [users, projects, tasks] = await Promise.all([
      m.collection("users").find({}).toArray(),
      m.collection("projects").find({}).toArray(),
      m.collection("tasks").find({}).toArray(),
    ]);
  } else {
    console.log(`${DRY ? "[THỬ — không ghi gì] " : ""}Chuyển dữ liệu OurTask (file ${FIXTURE}) → Hub`);
    ({ users, projects, tasks } = JSON.parse(readFileSync(FIXTURE!, "utf8")) as { users: MongoDoc[]; projects: MongoDoc[]; tasks: MongoDoc[] });
  }
  console.log(`  Đọc được: ${users.length} tài khoản, ${projects.length} dự án, ${tasks.length} công việc`);

  const report = { usersCreated: 0, usersMerged: 0, projects: 0, tasks: 0, skipped: 0, unmatchedAssignees: new Map<string, number>() };
  const admins: string[] = [];

  try {
    await db.$transaction(
      async (tx) => {
        // ---------- accounts ----------
        const idMap = new Map<string, string>(); // Mongo _id → Hub user id
        for (const u of users as MongoDoc[]) {
          const email = str(u.email).trim().toLowerCase();
          if (!email) continue;
          const role = ROLE[str(u.role)] ?? "MEMBER";
          let hub = await tx.user.findUnique({ where: { email } });
          if (hub) {
            report.usersMerged++;
            if (SUPER.has(email) && hub.systemRole !== "SUPER_ADMIN") hub = await tx.user.update({ where: { id: hub.id }, data: { systemRole: "SUPER_ADMIN" } });
          } else {
            hub = await tx.user.create({
              data: { email, name: str(u.name) || email, passwordHash: str(u.password), systemRole: SUPER.has(email) ? "SUPER_ADMIN" : "USER", createdAt: date(u.createdAt) },
            });
            report.usersCreated++;
          }
          idMap.set(String(u._id), hub.id);
          await tx.toolAccess.upsert({ where: { userId_tool: { userId: hub.id, tool: "tasks" } }, create: { userId: hub.id, tool: "tasks", role }, update: {} });
          if (role === "ADMIN") admins.push(email);
        }

        // Assignee names → accounts that can use the tool
        const people = await tx.user.findMany({
          where: { OR: [{ systemRole: "SUPER_ADMIN" }, { toolAccess: { some: { tool: "tasks" } } }] },
          select: { id: true, name: true },
        });
        const byName = new Map(people.map((p) => [p.name.trim().toLowerCase(), p.id]));
        const mapUser = (id: unknown) => (id ? idMap.get(String(id)) : undefined);
        const memberRows = (approved: unknown, pending: unknown) => {
          const rows = new Map<string, "APPROVED" | "PENDING">();
          for (const x of (pending as unknown[]) ?? []) {
            const id = mapUser(x);
            if (id) rows.set(id, "PENDING");
          }
          for (const x of (approved as unknown[]) ?? []) {
            const id = mapUser(x);
            if (id) rows.set(id, "APPROVED");
          }
          return [...rows].map(([userId, state]) => ({ userId, state }));
        };

        // ---------- projects ----------
        for (const p of projects as MongoDoc[]) {
          const legacyId = String(p._id);
          if (await tx.taskProject.findUnique({ where: { legacyId } })) {
            report.skipped++;
            continue;
          }
          await tx.taskProject.create({
            data: {
              legacyId,
              name: str(p.name) || "Dự án",
              description: str(p.description),
              status: PROJECT_STATUS[str(p.status)] ?? "ACTIVE",
              ownerId: mapUser(p.ownerId) ?? null,
              createdAt: date(p.createdAt),
              members: { create: memberRows(p.members, p.pendingRequests) },
            },
          });
          report.projects++;
        }

        // ---------- tasks ----------
        // OurTask did not link tasks to projects, but here every task needs one: they all go to the project "Chung"
        // (same id as the migration task_project_required creates), to be sorted into the right projects afterwards.
        if ((tasks as MongoDoc[]).length) {
          await tx.taskProject.upsert({
            where: { id: GENERAL_PROJECT_ID },
            create: { id: GENERAL_PROJECT_ID, name: "Chung", description: "Tạo tự động cho các công việc chưa thuộc dự án nào. Hãy chuyển từng công việc sang dự án phù hợp." },
            update: {},
          });
        }
        for (const [i, t] of (tasks as MongoDoc[]).entries()) {
          const legacyId = String(t._id);
          if (await tx.task.findUnique({ where: { legacyId } })) {
            report.skipped++;
            continue;
          }
          const assigneeName = str(t.assignee).trim();
          const assigneeId = assigneeName && assigneeName !== "Unassigned" ? byName.get(assigneeName.toLowerCase()) : undefined;
          let description = str(t.description);
          if (assigneeName && assigneeName !== "Unassigned" && !assigneeId) {
            report.unmatchedAssignees.set(assigneeName, (report.unmatchedAssignees.get(assigneeName) ?? 0) + 1);
            description = `${description}${description ? "\n\n" : ""}Người phụ trách (từ OurTask): ${assigneeName}`;
          }
          const topic = str(t.topic).trim();
          await tx.task.create({
            data: {
              legacyId,
              projectId: GENERAL_PROJECT_ID,
              title: str(t.title) || "Công việc",
              topic: !topic || topic === "General" ? "Chung" : topic,
              description,
              status: STATUS[str(t.status)] ?? "TODO",
              priority: PRIORITY[str(t.priority)] ?? "MEDIUM",
              assigneeId: assigneeId ?? null,
              dueDate: day(t.dueDate),
              startDate: day(t.startDate),
              endDate: day(t.endDate),
              tags: Array.isArray(t.tags) ? t.tags.map(String) : [],
              position: i,
              ownerId: mapUser(t.ownerId) ?? null,
              createdAt: date(t.createdAt),
              members: { create: memberRows(t.members, t.pendingRequests) },
            },
          });
          report.tasks++;
        }
        await tx.auditLog.create({ data: { tool: "tasks", action: "task.import_ourtask", entityType: "Task", meta: { projects: report.projects, tasks: report.tasks, dryRun: DRY } } });
        if (DRY) throw new DryRunRollback();
      },
      { timeout: 10 * 60_000, maxWait: 30_000 },
    );
  } catch (e) {
    if (!(e instanceof DryRunRollback)) throw e;
  } finally {
    await mongo?.close();
    await db.$disconnect();
  }

  console.log(`  Tài khoản: tạo mới ${report.usersCreated}, gộp với tài khoản sẵn có ${report.usersMerged}`);
  console.log(`  Dự án: thêm ${report.projects} · Công việc: thêm ${report.tasks} · Bỏ qua (đã chuyển trước đó): ${report.skipped}`);
  if (report.unmatchedAssignees.size) {
    console.log("  Người phụ trách không khớp tài khoản nào (đã ghi tên vào ghi chú của công việc):");
    for (const [name, n] of report.unmatchedAssignees) console.log(`    - ${name}: ${n} công việc`);
  }
  if (admins.length) console.log(`  Có vai trò Quản trị trong tool Công việc (OurTask cho tự đăng ký admin — hãy rà lại): ${admins.join(", ")}`);
  console.log(DRY ? "Chế độ thử: đã hoàn tác, database Hub không thay đổi." : "Xong.");
}

main().catch((e) => {
  console.error(`Lỗi: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
