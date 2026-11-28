import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.11", "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
  },
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

const WORKER_TOKEN = "vitest-news-token-0123456789abcdefghij";
process.env.AUTOPILOT_WORKER_TOKEN = WORKER_TOKEN;

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { getCurrentUser } from "@/core/auth/session";
import { POST } from "@/app/api/news/worker/route";
import { addCategory, addFeed, deleteCategory, requestRun, setCategoryEnabled } from "./actions";
import { loadNews, STATE_ROW } from "./service";
import { dateOfVN, shiftDate } from "./model";

const tag = `nw${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(who: "admin" | "reader" | "outsider") {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function worker(body: unknown, token: string | null = WORKER_TOKEN): Promise<{ status: number; json: Json }> {
  const res = await POST(
    new Request("http://hub.test/api/news/worker", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: (await res.json()) as Json };
}

const DATE = "2026-11-27";
let catId = "";
let feedId = "";
const src = (publisher: string, url: string) => ({ publisher, title: `Bài của ${publisher}`, url, publishedAt: 1_800_000_000_000 });

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  await db.user.create({ data: { email: email("admin"), name: "admin", passwordHash, toolAccess: { create: { tool: "news", role: "ADMIN" } } } });
  await db.user.create({ data: { email: email("reader"), name: "reader", passwordHash, toolAccess: { create: { tool: "news", role: "READER" } } } });
  await db.user.create({ data: { email: email("outsider"), name: "outsider", passwordHash, toolAccess: { create: { tool: "docs", role: "REVIEWER" } } } });
  // có sẵn một chuyên ngành của test để thao tác "sync" không nạp bộ mặc định vào database
  const c = await db.newsCategory.create({ data: { name: `${tag} Công nghệ`, position: -1000 } });
  catId = c.id;
  feedId = (await db.newsFeed.create({ data: { categoryId: catId, publisher: "VnExpress", url: `https://vnexpress.net/rss/${tag}.rss` } })).id;
});
afterAll(async () => {
  await db.newsState.deleteMany({ where: { id: STATE_ROW } });
  await db.newsCategory.deleteMany({ where: { name: { startsWith: tag } } });
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(() => jar.clear());

describe("managing sources", () => {
  it("is only for Bản tin admins, validates the RSS address and refuses duplicates", async () => {
    expect(await addCategory({ name: `${tag} x` })).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    await loginAs("reader");
    expect(await addCategory({ name: `${tag} x` })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await requestRun()).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    await loginAs("admin");
    expect(await addCategory({ name: "  " })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    const added = await addCategory({ name: `${tag} Kinh tế` });
    expect(added.ok).toBe(true);
    const cat = await db.newsCategory.findFirstOrThrow({ where: { name: `${tag} Kinh tế` } });

    const good = { categoryId: cat.id, publisher: "CafeF", url: "https://cafef.vn/vi-mo-dau-tu.rss", region: "vn", lang: "vi" };
    expect(await addFeed({ ...good, url: "javascript:alert(1)" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await addFeed({ ...good, url: "ftp://x.vn/a.rss" })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect((await addFeed(good)).ok).toBe(true);
    expect(await addFeed(good)).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await addFeed({ ...good, categoryId: "nope" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });

    expect((await deleteCategory(cat.id)).ok).toBe(true);
    expect(await db.newsFeed.count({ where: { categoryId: cat.id } })).toBe(0); // xóa kéo theo nguồn
  });
});

describe("worker API", () => {
  it("is closed without the right token", async () => {
    expect((await worker({ op: "sync" }, null)).status).toBe(401);
    expect((await worker({ op: "sync" }, "wrong-token-wrong-token-wrong-token")).status).toBe(401);
    expect((await worker({ op: "nope" })).status).toBe(400);
  });

  it("hands the worker the enabled categories with their feeds and the settings", async () => {
    const r = await worker({ op: "sync" });
    expect(r.status).toBe(200);
    expect(r.json.config).toEqual({ enabled: true, time: "07:00", perCategory: 6, maxAgeHours: 30 });
    const mine = r.json.categories.find((c: Json) => c.id === catId);
    expect(mine.feeds).toEqual([{ id: feedId, publisher: "VnExpress", url: expect.stringContaining(tag), region: "vn", lang: "vi" }]);
    await db.newsCategory.update({ where: { id: catId }, data: { enabled: false } });
    expect((await worker({ op: "sync" })).json.categories.some((c: Json) => c.id === catId)).toBe(false);
    await db.newsCategory.update({ where: { id: catId }, data: { enabled: true } });
  });

  it("lets only one run start at a time, and a manual request reaches the worker then clears", async () => {
    const clean = { lastRunDate: "", lastError: "", lastSummary: "", runningSince: null, runRequestedAt: null };
    await db.newsState.upsert({ where: { id: STATE_ROW }, create: { id: STATE_ROW }, update: clean });
    await loginAs("admin");
    expect((await requestRun()).ok).toBe(true);
    expect((await worker({ op: "sync" })).json.runRequested).toBe(true);

    expect((await worker({ op: "run_start" })).json.ok).toBe(true);
    expect((await worker({ op: "run_start" })).json.ok).toBe(false);
    expect((await worker({ op: "sync" })).json.running).toBe(true);

    expect((await worker({ op: "run_done", date: DATE, markDone: false, error: "Tin: lỗi", summary: "0 tin mới" })).json.ok).toBe(true);
    const s = await worker({ op: "sync" });
    expect(s.json).toMatchObject({ running: false, runRequested: false, lastRunDate: "" });
    expect((await db.newsState.findUniqueOrThrow({ where: { id: STATE_ROW } })).lastError).toBe("Tin: lỗi");

    await worker({ op: "run_done", date: DATE, markDone: true });
    expect((await worker({ op: "sync" })).json.lastRunDate).toBe(DATE);
  });

  it("records the health of each feed", async () => {
    await worker({ op: "feed_report", feeds: [{ id: feedId, ok: false, count: 0, error: "HTTP 404" }] });
    expect(await db.newsFeed.findUniqueOrThrow({ where: { id: feedId } })).toMatchObject({ lastOk: false, lastError: "HTTP 404", lastCount: 0 });
    await worker({ op: "feed_report", feeds: [{ id: feedId, ok: true, count: 42 }] });
    expect(await db.newsFeed.findUniqueOrThrow({ where: { id: feedId } })).toMatchObject({ lastOk: true, lastError: "", lastCount: 42 });
  });

  it("replaces a category's news for the day (no duplicates on re-run) and counts distinct publishers", async () => {
    const items = [
      { title: "Tin A", summary: "Tóm tắt A", sources: [src("VnExpress", "https://vnexpress.net/a"), src("Tuổi Trẻ", "https://tuoitre.vn/a"), src("Tuổi Trẻ", "https://tuoitre.vn/a2")] },
      { title: "Tin B", summary: "Tóm tắt B", sources: [src("BBC", "https://bbc.com/b")] },
    ];
    expect((await worker({ op: "category_done", date: DATE, categoryId: catId, items })).json).toMatchObject({ ok: true, saved: 2 });
    await worker({ op: "category_done", date: DATE, categoryId: catId, items: [items[1], items[0]] });
    const rows = await db.newsItem.findMany({ where: { categoryId: catId, date: DATE }, orderBy: { rank: "asc" } });
    expect(rows.map((r) => [r.title, r.rank, r.sourceCount])).toEqual([["Tin B", 0, 1], ["Tin A", 1, 2]]);

    // một ngày khác không bị đụng tới
    await worker({ op: "category_done", date: shiftDate(DATE, -1), categoryId: catId, items: [items[0]] });
    expect(await db.newsItem.count({ where: { categoryId: catId } })).toBe(3);
  });

  it("rejects links that are not http(s) and unknown categories are ignored", async () => {
    const bad = { title: "x", summary: "y", sources: [src("Lạ", "javascript:alert(1)")] };
    expect((await worker({ op: "category_done", date: DATE, categoryId: catId, items: [bad] })).status).toBe(400);
    expect((await worker({ op: "category_done", date: DATE, categoryId: catId, items: [{ title: "x", summary: "y", sources: [] }] })).status).toBe(400);
    expect((await worker({ op: "category_done", date: DATE, categoryId: "missing", items: [] })).json).toMatchObject({ ok: true, skipped: true });
  });
});

describe("reading the digest", () => {
  it("shows readers the news but never the feed addresses; admins also get the sources", async () => {
    await loginAs("reader");
    const asReader = await loadNews(DATE, (await getCurrentUser())!);
    const mine = asReader.categories.find((c) => c.id === catId)!;
    expect(mine.items.map((i) => i.title)).toEqual(["Tin B", "Tin A"]);
    expect(mine.items[1].sources.map((s) => s.url)).toContain("https://tuoitre.vn/a");
    expect(mine.feeds).toEqual([]);
    expect(asReader.canManage).toBe(false);
    expect(asReader.dates).toContain(DATE);

    await loginAs("admin");
    const asAdmin = await loadNews(DATE, (await getCurrentUser())!);
    expect(asAdmin.canManage).toBe(true);
    expect(asAdmin.categories.find((c) => c.id === catId)!.feeds).toHaveLength(1);
  });

  it("hides disabled categories from readers, and falls back to today for a bad date", async () => {
    expect((await setCategoryEnabled(catId, false)).ok).toBe(false); // chưa đăng nhập
    await loginAs("admin");
    expect((await setCategoryEnabled(catId, false)).ok).toBe(true);
    await loginAs("reader");
    const view = await loadNews("không-phải-ngày", (await getCurrentUser())!);
    expect(view.date).toBe(dateOfVN(Date.now()));
    expect(view.categories.some((c) => c.id === catId)).toBe(false);
    await db.newsCategory.update({ where: { id: catId }, data: { enabled: true } });
  });

  it("a user without a news role is not an admin", async () => {
    await loginAs("outsider");
    expect(await addCategory({ name: `${tag} y` })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });
});
