import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/core/db";
import { logger } from "@/core/logger";
import { configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { WORKER_ROW } from "@/modules/autopilot/service";
import { decryptSecret } from "@/modules/autopilot/crypto";
import { isSimilarTitle } from "@/modules/autopilot/model";

export const dynamic = "force-dynamic";

/**
 * Cổng cho worker (chạy trên máy/VPS đã đăng nhập Claude). Worker luôn là bên gọi ra; hub không bao giờ gọi vào worker.
 * Xác thực bằng AUTOPILOT_WORKER_TOKEN (biến môi trường), không dùng cookie đăng nhập. Chưa đặt token = cổng đóng.
 */

const LOG_CAP = 200_000;
const DIFF_CAP = 400_000;
const text = (max: number) => z.string().max(max);

const bodySchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("sync"), version: z.string().max(40).optional(), running: z.array(z.string().max(40)).max(20).optional() }),
  z.object({
    op: z.literal("project_ready"),
    projectId: z.string().max(40),
    ok: z.boolean(),
    error: text(1000).optional(),
    patch: z
      .object({
        path: text(1000),
        baseBranch: text(200),
        checks: z.array(text(300)).max(10),
        setup: text(300),
        links: z.array(text(200)).max(10),
        push: z.boolean(),
      })
      .optional(),
  }),
  z.object({ op: z.literal("claim"), taskId: z.string().max(40) }),
  // worker xin token (đã giải mã) của một tài khoản để dùng cho việc đang làm; token chỉ nằm trong bộ nhớ worker
  z.object({ op: z.literal("credential"), accountId: z.string().max(40) }),
  z.object({
    op: z.literal("account_report"),
    accountId: z.string().max(40),
    status: z.enum(["ok", "limited", "invalid"]),
    /** limited: thời điểm (ms) được dùng lại */
    until: z.number().int().positive().optional(),
    message: text(500).optional(),
    login: z.string().max(100).optional(),
  }),
  z.object({
    op: z.literal("task_update"),
    taskId: z.string().max(40),
    patch: z
      .object({
        status: z.enum(["review", "failed", "done", "approved"]).optional(),
        result: text(4000).optional(),
        stat: text(4000).optional(),
        prUrl: text(500).optional(),
        pushNote: text(500).optional(),
        branch: text(200).optional(),
        attempts: z.number().int().min(0).max(100).optional(),
      })
      .optional(),
    log: text(50_000).optional(),
    diff: text(DIFF_CAP).optional(),
  }),
  z.object({
    op: z.literal("scan_done"),
    projectId: z.string().max(40),
    /** true = ghi nhận đã quét hôm nay (không quét lại tự động trong ngày) */
    markScanned: z.boolean(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    report: text(20_000).optional(),
    tasks: z
      .array(z.object({ title: text(200), description: text(8000).optional(), priority: z.enum(["high", "medium", "low"]).optional() }))
      .max(8)
      .optional(),
  }),
]);

function authorized(req: Request): boolean {
  const expected = process.env.AUTOPILOT_WORKER_TOKEN ?? "";
  if (expected.length < 24) return false;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return json({ error: "bad request", issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) }, 400);
  const b = parsed.data;

  try {
    switch (b.op) {
      case "sync": {
        const now = new Date();
        const worker = await db.autopilotWorker.upsert({
          where: { id: WORKER_ROW },
          create: { id: WORKER_ROW, seenAt: now, version: b.version ?? "" },
          update: { seenAt: now, version: b.version ?? "" },
        });
        // Worker báo đúng những việc nó đang giữ. Việc "running" mà worker không còn giữ (worker khởi động lại, mất điện…)
        // được xếp lại hàng đợi; chờ 90 giây để không đụng việc vừa được nhận mà worker chưa kịp báo.
        if (b.running) {
          await db.autopilotTask.updateMany({
            where: { status: "running", id: { notIn: b.running }, startedAt: { lt: new Date(now.getTime() - 90_000) } },
            data: { status: "approved" },
          });
        }
        const config = await getToolConfig("autopilot");
        const [projects, tasks, running, accounts] = await Promise.all([
          db.autopilotProject.findMany({ orderBy: { createdAt: "asc" } }),
          db.autopilotTask.findMany({
            where: { status: { in: ["proposed", "todo", "approved", "running", "review"] } },
            select: { id: true, projectId: true, title: true, description: true, priority: true, status: true, approvedAt: true, attempts: true },
            orderBy: { approvedAt: "asc" },
            take: 500,
          }),
          b.running?.length ? db.autopilotTask.findMany({ where: { id: { in: b.running } }, select: { id: true, status: true } }) : Promise.resolve([]),
          // chỉ thông tin nhận diện, không có token; token lấy riêng bằng op "credential"
          db.autopilotAccount.findMany({ orderBy: [{ kind: "asc" }, { priority: "asc" }, { createdAt: "asc" }], select: { id: true, kind: true, label: true, enabled: true, priority: true, status: true, limitedUntil: true } }),
        ]);
        return json({
          now: now.getTime(),
          config: {
            scanTime: configString(config, "AUTOPILOT_SCAN_TIME"),
            maxParallel: configNumber(config, "AUTOPILOT_MAX_PARALLEL"),
            pausedUntil: worker.pausedUntil?.getTime() ?? 0,
          },
          projects: projects.map((p) => ({
            id: p.id,
            name: p.name,
            source: p.source,
            state: p.state,
            path: p.path,
            baseBranch: p.baseBranch,
            checks: p.checks,
            setup: p.setup,
            links: p.links,
            push: p.push,
            pr: p.pr,
            autoScan: p.autoScan,
            githubAccountId: p.githubAccountId,
            lastScanDate: p.lastScanDate,
            scanRequested: !!p.scanRequestedAt,
          })),
          tasks: tasks.map((t) => ({ ...t, approvedAt: t.approvedAt?.getTime() ?? 0 })),
          accounts: accounts.map((a) => ({ ...a, limitedUntil: a.limitedUntil?.getTime() ?? 0 })),
          // việc đã xong / lỗi / bị từ chối: chỉ để Claude biết mà không đề xuất lại khi quét
          history: (await db.autopilotTask.findMany({ where: { status: { in: ["done", "failed", "rejected"] } }, select: { projectId: true, title: true, status: true }, orderBy: { updatedAt: "desc" }, take: 400 })),
          // việc worker đang chạy nhưng người dùng đã từ chối / xóa → worker dừng lại
          cancel: b.running?.filter((id) => running.find((r) => r.id === id)?.status !== "running") ?? [],
        });
      }

      case "project_ready": {
        const where = { id: b.projectId, state: "PENDING" };
        if (b.ok && b.patch) {
          await db.autopilotProject.updateMany({ where, data: { ...b.patch, state: "READY", error: "" } });
        } else {
          await db.autopilotProject.updateMany({ where, data: { state: "ERROR", error: (b.error ?? "Worker không dùng được dự án này").slice(0, 1000) } });
        }
        return json({ ok: true });
      }

      case "claim": {
        // nguyên tử: chỉ một worker nhận được việc, và chỉ khi người dùng vẫn đang để trạng thái "approved"
        const r = await db.autopilotTask.updateMany({
          where: { id: b.taskId, status: "approved", project: { state: "READY" } },
          data: { status: "running", startedAt: new Date(), finishedAt: null, log: "", diff: "" },
        });
        return json({ ok: r.count === 1 });
      }

      case "credential": {
        const a = await db.autopilotAccount.findUnique({ where: { id: b.accountId }, select: { kind: true, enabled: true, secretEnc: true } });
        if (!a || !a.enabled) return json({ error: "not found" }, 404);
        const token = decryptSecret(a.secretEnc);
        if (!token) {
          await db.autopilotAccount.update({ where: { id: b.accountId }, data: { status: "invalid", lastError: "Không giải mã được token (khóa mã hóa đã đổi). Hãy xóa và nhập lại." } });
          return json({ error: "undecryptable" }, 409);
        }
        return json({ kind: a.kind, token });
      }

      case "account_report": {
        const now = new Date();
        const data =
          b.status === "ok"
            ? { status: "ok", lastError: "", limitedUntil: null, lastUsedAt: now, ...(b.login ? { login: b.login } : {}) }
            : b.status === "limited"
              ? { status: "limited", limitedUntil: new Date(b.until ?? now.getTime() + 30 * 60_000), lastError: b.message ?? "Hết hạn mức" }
              : { status: "invalid", lastError: b.message ?? "Token không dùng được" };
        await db.autopilotAccount.updateMany({ where: { id: b.accountId }, data });
        return json({ ok: true });
      }

      case "task_update": {
        const t = await db.autopilotTask.findUnique({ where: { id: b.taskId }, select: { status: true, log: true } });
        if (!t) return json({ error: "not found" }, 404);
        const data: Record<string, unknown> = {};
        if (b.log) data.log = (t.log + b.log).slice(-LOG_CAP);
        if (b.diff !== undefined) data.diff = b.diff.slice(0, DIFF_CAP);
        // trạng thái chỉ đổi khi việc vẫn đang chạy; nếu người dùng đã từ chối thì giữ nguyên "rejected"
        if (b.patch && t.status === "running") {
          Object.assign(data, b.patch);
          if (b.patch.status && b.patch.status !== "approved") data.finishedAt = new Date();
        }
        if (Object.keys(data).length) await db.autopilotTask.update({ where: { id: b.taskId }, data });
        return json({ ok: true, status: t.status });
      }

      case "scan_done": {
        const project = await db.autopilotProject.findUnique({ where: { id: b.projectId }, select: { id: true } });
        if (!project) return json({ ok: true });
        let added = 0;
        if (b.report !== undefined) {
          // so với MỌI việc của dự án (kể cả đã xong / bị từ chối): việc đã làm hoặc đã bị bỏ thì không đề xuất lại.
          // Claude hay diễn đạt lại bằng chữ khác nên so theo độ giống, không chỉ trùng từng chữ.
          const known = (await db.autopilotTask.findMany({ where: { projectId: b.projectId }, select: { title: true }, orderBy: { createdAt: "desc" }, take: 500 })).map((o) => o.title);
          const fresh: NonNullable<typeof b.tasks> = [];
          for (const t of b.tasks ?? []) {
            const title = t.title.trim();
            if (!title || known.some((k) => isSimilarTitle(k, title))) continue;
            fresh.push(t);
            known.push(title); // hai đề xuất giống nhau trong cùng lần quét cũng chỉ giữ một
          }
          await db.$transaction([
            ...fresh.map((t) =>
              db.autopilotTask.create({
                data: { projectId: b.projectId, title: t.title.trim(), description: t.description ?? "", priority: t.priority ?? "medium", status: "proposed", source: "ai" },
              }),
            ),
            db.autopilotReport.create({ data: { projectId: b.projectId, text: b.report, added: fresh.length } }),
          ]);
          added = fresh.length;
        }
        await db.autopilotProject.update({ where: { id: b.projectId }, data: { scanRequestedAt: null, ...(b.markScanned ? { lastScanDate: b.date } : {}) } });
        return json({ ok: true, added });
      }
    }
  } catch (e) {
    logger.error("autopilot worker api failed", { op: b.op, error: e });
    return json({ error: "internal" }, 500);
  }
}
