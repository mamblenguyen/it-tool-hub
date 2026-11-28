import "server-only";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { requireUser, toolRole, type HubUser } from "@/core/auth/session";
import { configBool, getToolConfig } from "@/core/tool-settings";
import { DEFAULT_NEWS, RUN_STALE_MS, isDateKey, isDueForAuto, todayVN, type CategoryDTO, type FeedDTO, type NewsItemDTO, type NewsSource, type NewsView, type Region, type Lang } from "./model";

export const STATE_ROW = "main";

export async function requireNewsAdmin(): Promise<HubUser> {
  const user = await requireUser();
  if (toolRole(user, "news") !== "ADMIN") throw new AppError("FORBIDDEN", "Bạn không có quyền quản lý Bản tin");
  return user;
}

/** Nạp bộ chuyên ngành + nguồn mặc định khi chưa có chuyên ngành nào. Gọi lặp lại vẫn an toàn. */
export async function seedDefaultsIfEmpty(): Promise<boolean> {
  if ((await db.newsCategory.count()) > 0) return false;
  await db.$transaction(
    DEFAULT_NEWS.map((c, i) =>
      db.newsCategory.create({
        data: { name: c.name, position: i, feeds: { create: c.feeds.map((f) => ({ publisher: f.publisher, url: f.url, region: f.region ?? "vn", lang: f.lang ?? "vi" })) } },
      }),
    ),
  );
  return true;
}

function parseSources(v: unknown): NewsSource[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    if (typeof o.url !== "string" || typeof o.publisher !== "string") return [];
    return [{ publisher: o.publisher, title: typeof o.title === "string" ? o.title : "", url: o.url, publishedAt: typeof o.publishedAt === "number" ? o.publishedAt : 0 }];
  });
}

/** Bản tin của một ngày (mặc định hôm nay) kèm trạng thái chạy. `canManage` mới được thấy danh sách nguồn. */
export async function loadNews(dateParam: string | undefined, user: HubUser): Promise<NewsView> {
  const today = todayVN();
  const date = isDateKey(dateParam) ? dateParam : today;
  const canManage = toolRole(user, "news") === "ADMIN";
  const now = Date.now();

  const [categories, items, dateRows, state, config] = await Promise.all([
    db.newsCategory.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { feeds: { orderBy: [{ publisher: "asc" }, { createdAt: "asc" }] } } }),
    db.newsItem.findMany({ where: { date }, orderBy: { rank: "asc" } }),
    db.newsItem.findMany({ distinct: ["date"], select: { date: true }, orderBy: { date: "desc" }, take: 30 }),
    db.newsState.findUnique({ where: { id: STATE_ROW } }),
    getToolConfig("news"),
  ]);

  const byCat = new Map<string, NewsItemDTO[]>();
  for (const it of items) {
    const list = byCat.get(it.categoryId) ?? [];
    list.push({ id: it.id, categoryId: it.categoryId, rank: it.rank, title: it.title, summary: it.summary, sources: parseSources(it.sources), sourceCount: it.sourceCount });
    byCat.set(it.categoryId, list);
  }

  return {
    date,
    today,
    dates: dateRows.map((d) => d.date),
    categories: categories
      .filter((c) => canManage || c.enabled)
      .map<CategoryDTO>((c) => ({
        id: c.id,
        name: c.name,
        enabled: c.enabled,
        items: byCat.get(c.id) ?? [],
        // danh sách nguồn (kèm địa chỉ RSS) chỉ gửi cho người quản lý
        feeds: (canManage ? c.feeds : []).map<FeedDTO>((f) => ({
          id: f.id,
          categoryId: f.categoryId,
          publisher: f.publisher,
          url: f.url,
          region: (f.region === "intl" ? "intl" : "vn") as Region,
          lang: (["en", "ja"].includes(f.lang) ? f.lang : "vi") as Lang,
          enabled: f.enabled,
          lastOk: f.lastOk,
          lastCount: f.lastCount,
          lastError: f.lastError,
          lastFetchedAt: f.lastFetchedAt?.getTime() ?? 0,
        })),
      })),
    state: {
      lastRunDate: state?.lastRunDate ?? "",
      lastRunAt: state?.lastRunAt?.getTime() ?? 0,
      lastError: state?.lastError ?? "",
      lastSummary: state?.lastSummary ?? "",
      running: !!state?.runningSince && now - state.runningSince.getTime() < RUN_STALE_MS,
      autoEnabled: configBool(config, "NEWS_ENABLED"),
    },
    canManage,
    autoDue:
      date === today &&
      configBool(config, "NEWS_ENABLED") &&
      isDueForAuto({ lastRunDate: state?.lastRunDate ?? "", lastRunAtMs: state?.lastRunAt?.getTime() ?? 0, running: !!state?.runningSince && now - state.runningSince.getTime() < RUN_STALE_MS }, now),
  };
}
