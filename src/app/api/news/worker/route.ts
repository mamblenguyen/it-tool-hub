import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/core/db";
import { logger } from "@/core/logger";
import { configBool, configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { RUN_STALE_MS } from "@/modules/news/model";
import { STATE_ROW, seedDefaultsIfEmpty } from "@/modules/news/service";

export const dynamic = "force-dynamic";

/**
 * Cổng cho worker của Bản tin. Dùng chung worker và token với Autopilot (AUTOPILOT_WORKER_TOKEN): worker luôn là bên gọi ra,
 * hub không bao giờ gọi vào worker. Chưa đặt token = cổng đóng.
 */

const httpUrl = z
  .string()
  .max(1500)
  .refine((v) => {
    try {
      return ["http:", "https:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "url");

const bodySchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("sync"), version: z.string().max(40).optional() }),
  // worker nhận quyền chạy; chỉ một worker chạy tại một thời điểm
  z.object({ op: z.literal("run_start") }),
  z.object({
    op: z.literal("feed_report"),
    feeds: z.array(z.object({ id: z.string().max(40), ok: z.boolean(), count: z.number().int().min(0).max(100_000), error: z.string().max(300).optional() })).max(300),
  }),
  z.object({
    op: z.literal("category_done"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    categoryId: z.string().max(40),
    items: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(300),
          summary: z.string().trim().min(1).max(1500),
          sources: z
            .array(z.object({ publisher: z.string().trim().min(1).max(80), title: z.string().max(400), url: httpUrl, publishedAt: z.number().int().min(0) }))
            .min(1)
            .max(12),
        }),
      )
      .max(30),
  }),
  z.object({
    op: z.literal("run_done"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** true = ghi nhận đã chạy hôm nay (không tự chạy lại trong ngày) */
    markDone: z.boolean(),
    error: z.string().max(500).optional(),
    summary: z.string().max(500).optional(),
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
        await seedDefaultsIfEmpty();
        const state = await db.newsState.upsert({
          where: { id: STATE_ROW },
          create: { id: STATE_ROW, workerSeenAt: now },
          update: { workerSeenAt: now },
        });
        const [config, categories] = await Promise.all([
          getToolConfig("news"),
          db.newsCategory.findMany({
            where: { enabled: true },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true, name: true, feeds: { where: { enabled: true }, select: { id: true, publisher: true, url: true, region: true, lang: true } } },
          }),
        ]);
        return json({
          now: now.getTime(),
          config: {
            enabled: configBool(config, "NEWS_ENABLED"),
            time: configString(config, "NEWS_TIME"),
            perCategory: configNumber(config, "NEWS_ITEMS_PER_CATEGORY"),
            maxAgeHours: configNumber(config, "NEWS_MAX_AGE_HOURS"),
          },
          lastRunDate: state.lastRunDate,
          runRequested: !!state.runRequestedAt,
          running: !!state.runningSince && now.getTime() - state.runningSince.getTime() < RUN_STALE_MS,
          categories: categories.filter((c) => c.feeds.length > 0),
        });
      }

      case "run_start": {
        const stale = new Date(Date.now() - RUN_STALE_MS);
        const r = await db.newsState.updateMany({ where: { id: STATE_ROW, OR: [{ runningSince: null }, { runningSince: { lt: stale } }] }, data: { runningSince: new Date() } });
        return json({ ok: r.count === 1 });
      }

      case "feed_report": {
        const now = new Date();
        await db.$transaction(
          b.feeds.map((f) =>
            db.newsFeed.updateMany({ where: { id: f.id }, data: { lastOk: f.ok, lastCount: f.count, lastError: f.ok ? "" : (f.error ?? "Không đọc được").slice(0, 300), lastFetchedAt: now } }),
          ),
        );
        return json({ ok: true });
      }

      case "category_done": {
        if (!(await db.newsCategory.findUnique({ where: { id: b.categoryId }, select: { id: true } }))) return json({ ok: true, skipped: true });
        // Mỗi lần chạy thay hẳn tin của (ngày, chuyên ngành) đó: chạy lại trong ngày không sinh tin trùng.
        await db.$transaction([
          db.newsItem.deleteMany({ where: { date: b.date, categoryId: b.categoryId } }),
          ...b.items.map((it, i) =>
            db.newsItem.create({
              data: {
                date: b.date,
                categoryId: b.categoryId,
                rank: i,
                title: it.title,
                summary: it.summary,
                sources: it.sources,
                sourceCount: new Set(it.sources.map((s) => s.publisher)).size,
              },
            }),
          ),
        ]);
        return json({ ok: true, saved: b.items.length });
      }

      case "run_done": {
        const now = new Date();
        const data = {
          runningSince: null,
          runRequestedAt: null,
          lastRunAt: now,
          lastError: b.error ?? "",
          lastSummary: b.summary ?? "",
          ...(b.markDone ? { lastRunDate: b.date } : {}),
        };
        await db.newsState.upsert({ where: { id: STATE_ROW }, create: { id: STATE_ROW, ...data }, update: data });
        return json({ ok: true });
      }
    }
  } catch (e) {
    logger.error("news worker api failed", { op: b.op, error: e });
    return json({ error: "internal" }, 500);
  }
}
