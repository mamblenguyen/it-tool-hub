import "server-only";
import { db } from "@/core/db";
import { logger } from "@/core/logger";
import { configBool, configNumber, getToolConfig } from "@/core/tool-settings";
import { buildCandidates, parseFeed, pickStories, type FeedItem } from "./feed";
import { RUN_STALE_MS, dateOfVN, isDueForAuto, type Lang } from "./model";
import { STATE_ROW, seedDefaultsIfEmpty } from "./service";

/**
 * Thu thập bản tin ngay trên hub (Vercel), không cần worker hay Claude:
 * đọc RSS các nguồn đang bật → lọc bài mới → gom bài cùng sự kiện → lưu tin nổi bật của từng chuyên ngành theo ngày.
 */

export type CollectResult = { ran: boolean; saved: number; failures: string[]; reason?: string };

/** Chỉ cho đọc địa chỉ công khai: chặn localhost / mạng nội bộ phòng khi ai đó nhập nguồn trỏ vào hạ tầng trong */
export function isPublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "[::1]" || h.startsWith("[")) return false;
    if (/^(127|10|0)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function fetchFeedText(url: string): Promise<string> {
  if (!isPublicHttpUrl(url)) throw new Error("Địa chỉ không hợp lệ");
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; HubNewsBot/1.0)", accept: "application/rss+xml, application/xml, text/xml, */*" },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).slice(0, 3_000_000);
}

export async function collectNews(opts: { fetchText?: (url: string) => Promise<string>; now?: number } = {}): Promise<CollectResult> {
  const fetchText = opts.fetchText ?? fetchFeedText;
  const now = opts.now ?? Date.now();

  await seedDefaultsIfEmpty();
  await db.newsState.upsert({ where: { id: STATE_ROW }, create: { id: STATE_ROW }, update: {} });
  // khóa: tại một thời điểm chỉ một lần thu thập chạy (cron, người mở trang và nút bấm tay có thể trùng nhau)
  const lock = await db.newsState.updateMany({
    where: { id: STATE_ROW, OR: [{ runningSince: null }, { runningSince: { lt: new Date(now - RUN_STALE_MS) } }] },
    data: { runningSince: new Date(now) },
  });
  if (lock.count !== 1) return { ran: false, saved: 0, failures: [], reason: "Đang có một lần cập nhật khác chạy, thử lại sau ít phút" };

  const failures: string[] = [];
  let saved = 0;
  try {
    const config = await getToolConfig("news");
    const perCategory = configNumber(config, "NEWS_ITEMS_PER_CATEGORY");
    const maxAgeHours = configNumber(config, "NEWS_MAX_AGE_HOURS");
    const date = dateOfVN(now);

    const categories = await db.newsCategory.findMany({
      where: { enabled: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: { feeds: { where: { enabled: true } } },
    });

    // mỗi địa chỉ chỉ tải một lần dù nằm ở nhiều chuyên ngành
    const downloads = new Map<string, Promise<{ items: FeedItem[]; error: string }>>();
    const download = (url: string) => {
      let p = downloads.get(url);
      if (!p) {
        p = fetchText(url).then(
          (xml) => {
            const items = parseFeed(xml);
            return { items, error: items.length ? "" : "Không có bài nào trong nguồn" };
          },
          (e: unknown) => ({ items: [] as FeedItem[], error: String((e as Error)?.message ?? e).slice(0, 200) }),
        );
        downloads.set(url, p);
      }
      return p;
    };

    const perCat = await Promise.all(
      categories.map(async (cat) => ({
        cat,
        results: await Promise.all(
          cat.feeds.map(async (f) => {
            const r = await download(f.url);
            return { f, feed: { publisher: f.publisher, lang: (["en", "ja"].includes(f.lang) ? f.lang : "vi") as Lang }, items: r.items, error: r.error };
          }),
        ),
      })),
    );

    const stamp = new Date(now);
    await db.$transaction(
      perCat.flatMap(({ results }) =>
        results.map((r) => db.newsFeed.update({ where: { id: r.f.id }, data: { lastOk: !r.error, lastCount: r.items.length, lastError: r.error, lastFetchedAt: stamp } })),
      ),
    );

    for (const { cat, results } of perCat) {
      const candidates = buildCandidates(results, { now, maxAgeHours });
      const stories = pickStories(candidates, perCategory);
      if (stories.length === 0) {
        failures.push(`${cat.name}: không có bài mới nào (giữ nguyên tin cũ)`);
        continue;
      }
      // thay hẳn tin của (ngày, chuyên ngành): chạy lại trong ngày không sinh tin trùng
      await db.$transaction([
        db.newsItem.deleteMany({ where: { date, categoryId: cat.id } }),
        ...stories.map((s, i) =>
          db.newsItem.create({ data: { date, categoryId: cat.id, rank: i, title: s.title, summary: s.summary, sources: s.sources, sourceCount: s.publishers } }),
        ),
      ]);
      saved += stories.length;
    }
  } catch (e) {
    logger.error("news collect failed", { error: e });
    failures.push("Lỗi hệ thống khi thu thập tin");
  } finally {
    const date = dateOfVN(now);
    await db.newsState.update({
      where: { id: STATE_ROW },
      data: { runningSince: null, lastRunAt: new Date(), lastError: failures.join(" · ").slice(0, 500), lastSummary: `${saved} tin`, ...(failures.length === 0 ? { lastRunDate: date } : {}) },
    });
  }
  return { ran: true, saved, failures };
}

/** Tự chạy khi: bật tự động, chưa chạy thành công hôm nay, đã qua giờ cron, không có lần nào đang chạy, và lần thử gần nhất cách ≥ 30 phút */
export async function collectIfDue(now = Date.now()): Promise<CollectResult | null> {
  const [state, config] = await Promise.all([db.newsState.findUnique({ where: { id: STATE_ROW } }), getToolConfig("news")]);
  if (!configBool(config, "NEWS_ENABLED")) return null;
  if (!isDueForAuto({ lastRunDate: state?.lastRunDate ?? "", lastRunAtMs: state?.lastRunAt?.getTime() ?? 0, running: !!state?.runningSince && now - state.runningSince.getTime() < RUN_STALE_MS }, now)) return null;
  return collectNews({ now });
}
