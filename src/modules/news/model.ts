import { z } from "zod";

/** Giờ Việt Nam cố định (UTC+7, không có giờ mùa hè): bản tin luôn tính theo ngày ở Việt Nam dù server đặt múi giờ nào. */
export const NEWS_TZ_OFFSET_MS = 7 * 3_600_000;

export const dateOfVN = (ms: number): string => new Date(ms + NEWS_TZ_OFFSET_MS).toISOString().slice(0, 10);
export const todayVN = (): string => dateOfVN(Date.now());
export const isDateKey = (s: string | undefined | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

export function formatDateVN(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

/** Worker coi run là "đang chạy" trong tối đa chừng này; quá hạn thì coi như worker đã chết giữa chừng */
export const RUN_STALE_MS = 40 * 60_000;
export const WORKER_ONLINE_MS = 60_000;

export type Region = "vn" | "intl";
export type Lang = "vi" | "en" | "ja";
export const REGION_LABEL: Record<Region, string> = { vn: "Trong nước", intl: "Quốc tế" };
export const LANG_LABEL: Record<Lang, string> = { vi: "Tiếng Việt", en: "Tiếng Anh", ja: "Tiếng Nhật" };

export type NewsSource = { publisher: string; title: string; url: string; publishedAt: number };

export type NewsItemDTO = {
  id: string;
  categoryId: string;
  rank: number;
  title: string;
  summary: string;
  sources: NewsSource[];
  sourceCount: number;
};

export type FeedDTO = {
  id: string;
  categoryId: string;
  publisher: string;
  url: string;
  region: Region;
  lang: Lang;
  enabled: boolean;
  lastOk: boolean | null;
  lastCount: number;
  lastError: string;
  lastFetchedAt: number;
};

export type CategoryDTO = { id: string; name: string; enabled: boolean; items: NewsItemDTO[]; feeds: FeedDTO[] };

export type NewsStateDTO = {
  lastRunDate: string;
  lastRunAt: number;
  lastError: string;
  lastSummary: string;
  runRequested: boolean;
  running: boolean;
  workerOnline: boolean;
  scanTime: string;
  /** Tự động cập nhật mỗi sáng đang bật (Super Admin chỉnh ở Cài đặt tool) */
  autoEnabled: boolean;
};

export type NewsView = {
  date: string;
  today: string;
  /** Các ngày đã có bản tin, mới nhất trước (để chuyển ngày) */
  dates: string[];
  categories: CategoryDTO[];
  state: NewsStateDTO;
  canManage: boolean;
};

/* ---------- đầu vào ---------- */

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Địa chỉ RSS phải bắt đầu bằng http:// hoặc https://");

export const categoryInputSchema = z.object({ name: z.string().trim().min(1, "Nhập tên chuyên ngành").max(60) });

export const feedInputSchema = z.object({
  categoryId: z.string().min(1).max(40),
  publisher: z.string().trim().min(1, "Nhập tên báo").max(60),
  url: httpUrl,
  region: z.enum(["vn", "intl"]),
  lang: z.enum(["vi", "en", "ja"]),
});

/* ---------- nguồn mặc định (địa chỉ RSS đã được kiểm tra đang trả về bài mới) ---------- */

type Seed = { publisher: string; url: string; region?: Region; lang?: Lang };
const google = (q: string) => `https://news.google.com/rss/search?q=site:reuters.com+${q}+when:2d&hl=en-US&gl=US&ceid=US:en`;
const REUTERS = "Reuters (qua Google News)";

export const DEFAULT_NEWS: { name: string; feeds: Seed[] }[] = [
  {
    name: "Thời sự",
    feeds: [
      { publisher: "VnExpress", url: "https://vnexpress.net/rss/thoi-su.rss" },
      { publisher: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/thoi-su.rss" },
      { publisher: "Thanh Niên", url: "https://thanhnien.vn/rss/thoi-su.rss" },
      { publisher: "Dân trí", url: "https://dantri.com.vn/rss/thoi-su.rss" },
      { publisher: "VietnamNet", url: "https://vietnamnet.vn/rss/thoi-su.rss" },
      { publisher: "VTV", url: "https://vtv.vn/rss/chinh-tri.rss" },
      { publisher: "VTV", url: "https://vtv.vn/rss/xa-hoi.rss" },
      { publisher: "Báo Chính phủ", url: "https://baochinhphu.vn/thoi-su.rss" },
      { publisher: "BBC Tiếng Việt", url: "https://feeds.bbci.co.uk/vietnamese/rss.xml", region: "intl" },
    ],
  },
  {
    name: "Kinh tế - Tài chính",
    feeds: [
      { publisher: "VnExpress", url: "https://vnexpress.net/rss/kinh-doanh.rss" },
      { publisher: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/kinh-doanh.rss" },
      { publisher: "Thanh Niên", url: "https://thanhnien.vn/rss/kinh-te.rss" },
      { publisher: "Dân trí", url: "https://dantri.com.vn/rss/kinh-doanh.rss" },
      { publisher: "VietnamNet", url: "https://vietnamnet.vn/rss/kinh-doanh.rss" },
      { publisher: "VTV", url: "https://vtv.vn/rss/kinh-te.rss" },
      { publisher: "Báo Chính phủ", url: "https://baochinhphu.vn/kinh-te.rss" },
      { publisher: "CafeF", url: "https://cafef.vn/vi-mo-dau-tu.rss" },
      { publisher: "CafeF", url: "https://cafef.vn/thi-truong-chung-khoan.rss" },
      { publisher: "CafeF", url: "https://cafef.vn/doanh-nghiep.rss" },
      { publisher: "BBC", url: "https://feeds.bbci.co.uk/news/business/rss.xml", region: "intl", lang: "en" },
      { publisher: REUTERS, url: google("business"), region: "intl", lang: "en" },
    ],
  },
  {
    name: "Công nghệ",
    feeds: [
      { publisher: "VnExpress", url: "https://vnexpress.net/rss/so-hoa.rss" },
      { publisher: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/nhip-song-so.rss" },
      { publisher: "Thanh Niên", url: "https://thanhnien.vn/rss/cong-nghe.rss" },
      { publisher: "Dân trí", url: "https://dantri.com.vn/rss/cong-nghe.rss" },
      { publisher: "VietnamNet", url: "https://vietnamnet.vn/rss/cong-nghe/thi-truong.rss" },
      { publisher: "VTV", url: "https://vtv.vn/rss/cong-nghe.rss" },
      { publisher: "Báo Chính phủ", url: "https://baochinhphu.vn/khoa-hoc-cong-nghe.rss" },
      { publisher: "BBC", url: "https://feeds.bbci.co.uk/news/technology/rss.xml", region: "intl", lang: "en" },
      { publisher: "The Verge", url: "https://www.theverge.com/rss/index.xml", region: "intl", lang: "en" },
      { publisher: "TechCrunch", url: "https://techcrunch.com/feed/", region: "intl", lang: "en" },
      { publisher: REUTERS, url: google("technology"), region: "intl", lang: "en" },
    ],
  },
  {
    name: "Trí tuệ nhân tạo",
    feeds: [
      { publisher: "VTV", url: "https://vtv.vn/rss/cong-nghe/tri-tue-nhan-tao.rss" },
      { publisher: "The Verge", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", region: "intl", lang: "en" },
      { publisher: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/", region: "intl", lang: "en" },
      { publisher: REUTERS, url: google("artificial+intelligence"), region: "intl", lang: "en" },
    ],
  },
  {
    name: "Thế giới",
    feeds: [
      { publisher: "VnExpress", url: "https://vnexpress.net/rss/the-gioi.rss" },
      { publisher: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/the-gioi.rss" },
      { publisher: "Thanh Niên", url: "https://thanhnien.vn/rss/the-gioi.rss" },
      { publisher: "Dân trí", url: "https://dantri.com.vn/rss/the-gioi.rss" },
      { publisher: "VietnamNet", url: "https://vietnamnet.vn/rss/the-gioi.rss" },
      { publisher: "VTV", url: "https://vtv.vn/rss/the-gioi.rss" },
      { publisher: "BBC", url: "https://feeds.bbci.co.uk/news/world/rss.xml", region: "intl", lang: "en" },
      { publisher: REUTERS, url: google("world"), region: "intl", lang: "en" },
    ],
  },
];
