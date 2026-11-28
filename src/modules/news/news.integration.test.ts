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

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { getCurrentUser } from "@/core/auth/session";
import { GET } from "@/app/api/news/cron/route";
import { addCategory, addFeed, deleteCategory, runNow, setCategoryEnabled } from "./actions";
import { collectIfDue, collectNews, isPublicHttpUrl } from "./collector";
import { loadNews, STATE_ROW } from "./service";
import { dateOfVN } from "./model";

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
    expect(await runNow()).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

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

describe("collecting news on the hub", () => {
  const rss = (items: [string, string, string?][]) =>
    `<rss><channel>${items.map(([t, u, d]) => `<item><title>${t}</title><link>${u}</link><description>${d ?? ""}</description><pubDate>${new Date(Date.now() - 3_600_000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
  const feedUrl = (host: string) => `https://${host}.example.com/${tag}.rss`;
  let feed2 = "";
  const fake = (broken: string[] = []) => async (url: string) => {
    if (broken.includes(url)) throw new Error("HTTP 404");
    if (url === feedUrl("vnexpress"))
      return rss([["Moody's nâng xếp hạng tín nhiệm Việt Nam lên Ba1 ổn định", "https://vnexpress.net/a", "Ngày 27/11 Moody's nâng xếp hạng tín nhiệm của Việt Nam lên Ba1."], ["Thời tiết miền Bắc chuyển lạnh vào cuối tuần", "https://vnexpress.net/b"]]);
    if (url === feed2) return rss([["Moody's nâng hạng tín nhiệm quốc gia Việt Nam lên Ba1 triển vọng ổn định", "https://tuoitre.vn/a"]]);
    return rss([]);
  };

  beforeAll(async () => {
    feed2 = feedUrl("tuoitre");
    await db.newsFeed.update({ where: { id: feedId }, data: { url: feedUrl("vnexpress") } });
    await db.newsFeed.create({ data: { categoryId: catId, publisher: "Tuổi Trẻ", url: feed2 } });
    await db.newsState.upsert({ where: { id: STATE_ROW }, create: { id: STATE_ROW }, update: { lastRunDate: "", lastError: "", runningSince: null, lastRunAt: null } });
  });

  it("groups the same event across publishers, stores it for today and records feed health", async () => {
    const r = await collectNews({ fetchText: fake() });
    expect(r.ran).toBe(true);
    const today = dateOfVN(Date.now());
    const rows = await db.newsItem.findMany({ where: { categoryId: catId, date: today }, orderBy: { rank: "asc" } });
    expect(rows[0]).toMatchObject({ sourceCount: 2 });
    expect(rows[0].title).toMatch(/Moody/);
    expect((rows[0].sources as { url: string }[]).map((x) => x.url).sort()).toEqual(["https://tuoitre.vn/a", "https://vnexpress.net/a"]);
    expect(rows[1].sourceCount).toBe(1);
    expect(await db.newsFeed.findUniqueOrThrow({ where: { id: feedId } })).toMatchObject({ lastOk: true, lastCount: 2, lastError: "" });
    expect(await db.newsState.findUniqueOrThrow({ where: { id: STATE_ROW } })).toMatchObject({ lastRunDate: today, runningSince: null });
  });

  it("replaces the day's news on a re-run (no duplicates) and keeps old news when every source fails", async () => {
    const today = dateOfVN(Date.now());
    await collectNews({ fetchText: fake() });
    expect(await db.newsItem.count({ where: { categoryId: catId, date: today } })).toBe(rows2());
    const before = await db.newsItem.count({ where: { categoryId: catId, date: today } });

    const r = await collectNews({ fetchText: fake([feedUrl("vnexpress"), feed2]) });
    expect(r.failures.join(" ")).toContain("giữ nguyên tin cũ");
    expect(await db.newsItem.count({ where: { categoryId: catId, date: today } })).toBe(before);
    expect(await db.newsFeed.findUniqueOrThrow({ where: { id: feedId } })).toMatchObject({ lastOk: false, lastError: "HTTP 404" });
    const st = await db.newsState.findUniqueOrThrow({ where: { id: STATE_ROW } });
    expect(st.lastError).toContain("giữ nguyên tin cũ");
    expect(st.runningSince).toBeNull();
    function rows2() {
      return 2;
    }
  });

  it("does not start while another run holds the lock, and a stale lock is ignored", async () => {
    await db.newsState.update({ where: { id: STATE_ROW }, data: { runningSince: new Date() } });
    expect(await collectNews({ fetchText: fake() })).toMatchObject({ ran: false });
    await db.newsState.update({ where: { id: STATE_ROW }, data: { runningSince: new Date(Date.now() - 10 * 60_000) } });
    expect((await collectNews({ fetchText: fake() })).ran).toBe(true);
  });

  it("collectIfDue respects the on/off switch and the 'already ran today' rule", async () => {
    const at = Date.parse(dateOfVN(Date.now()) + "T01:00:00Z"); // 08:00 giờ Việt Nam hôm nay
    await db.newsState.update({ where: { id: STATE_ROW }, data: { lastRunDate: dateOfVN(at), runningSince: null } });
    expect(await collectIfDue(at)).toBeNull(); // hôm nay đã chạy
    await db.newsState.update({ where: { id: STATE_ROW }, data: { lastRunDate: "2000-01-01", lastRunAt: null } });
    await db.toolSetting.upsert({ where: { tool_key: { tool: "news", key: "NEWS_ENABLED" } }, create: { tool: "news", key: "NEWS_ENABLED", value: "false" }, update: { value: "false" } });
    expect(await collectIfDue(at)).toBeNull(); // đã tắt tự động
    await db.toolSetting.deleteMany({ where: { tool: "news", key: "NEWS_ENABLED" } });
  });

  it("blocks private and non-http addresses", () => {
    for (const u of ["http://localhost/x", "http://127.0.0.1/x", "http://192.168.1.5/x", "http://10.0.0.1/x", "http://169.254.169.254/x", "http://172.16.0.1/x", "ftp://a.com/x", "file:///etc/passwd", "nope"]) expect(isPublicHttpUrl(u), u).toBe(false);
    expect(isPublicHttpUrl("https://vnexpress.net/rss/thoi-su.rss")).toBe(true);
  });
});

describe("cron route", () => {
  const call = (auth?: string) => GET(new Request("http://hub.test/api/news/cron", { headers: auth ? { authorization: auth } : {} }));

  it("requires CRON_SECRET when it is set, and reports 'not due' instead of running when nothing is due", async () => {
    process.env.CRON_SECRET = "cron-secret-0123456789";
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    await db.newsState.update({ where: { id: STATE_ROW }, data: { lastRunDate: dateOfVN(Date.now()), runningSince: null } });
    const ok = await call("Bearer cron-secret-0123456789");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ran: false });
    delete process.env.CRON_SECRET;
  });
});

describe("reading the digest", () => {
  beforeAll(async () => {
    // tin của một ngày cố định, dùng để kiểm tra phần đọc (không phụ thuộc lần thu thập ở trên)
    await db.newsItem.deleteMany({ where: { categoryId: catId, date: DATE } });
    await db.newsItem.createMany({
      data: [
        { date: DATE, categoryId: catId, rank: 0, title: "Tin B", summary: "Tóm tắt B", sources: [src("BBC", "https://bbc.com/b")], sourceCount: 1 },
        { date: DATE, categoryId: catId, rank: 1, title: "Tin A", summary: "Tóm tắt A", sources: [src("VnExpress", "https://vnexpress.net/a"), src("Tuổi Trẻ", "https://tuoitre.vn/a")], sourceCount: 2 },
      ],
    });
  });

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
    expect(asAdmin.categories.find((c) => c.id === catId)!.feeds.length).toBeGreaterThanOrEqual(1);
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
