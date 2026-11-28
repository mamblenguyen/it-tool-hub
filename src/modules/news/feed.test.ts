import { describe, expect, it } from "vitest";
import { buildCandidates, clip, parseFeed, parseFeedDate, pickStories, sameEvent, type Candidate } from "./feed";
import { isDueForAuto } from "./model";

const T = (iso: string) => Date.parse(iso);

describe("parseFeedDate", () => {
  it("understands the date formats of the real feeds", () => {
    const want = T("2026-11-27T10:28:17Z"); // 17:28:17 giờ Việt Nam
    for (const s of [
      "Fri, 27 Nov 2026 17:28:17 +07",
      "Fri, 27 Nov 2026 17:28:17 +0700",
      "Fri, 27 Nov 26 17:28:17 +0700", // CafeF, Thanh Niên: năm 2 chữ số
      "Fri, 27 Nov 2026 10:28:17 GMT", // Google News
      "2026-11-27T10:28:17Z",
      "2026-11-27T17:28:17+07:00",
      "11/27/2026 5:28:17 PM", // Báo Chính phủ: giờ Việt Nam
      "Fri, 27 Nov 2026 17:28:17", // không ghi múi giờ = giờ Việt Nam
    ])
      expect(parseFeedDate(s), s).toBe(want);
    expect(parseFeedDate("không phải ngày")).toBe(0);
    expect(parseFeedDate("")).toBe(0);
  });
});

describe("parseFeed", () => {
  it("reads RSS with CDATA, entities (including &aacute; style) and html", () => {
    const rss = `<rss><channel><title>x</title>
      <item><title><![CDATA[Giá vàng &amp; USD tăng]]></title><link>https://a.vn/1</link><description><![CDATA[<p>Nội dung <b>chính</b></p>]]></description><pubDate>Fri, 27 Nov 2026 17:00:00 +0700</pubDate></item>
      <item><title>Ph&oacute; thủ tướng y&ecirc;u cầu &Ocirc;ng &ndash; b&agrave;</title><link>https://a.vn/2</link></item>
      <item><title>Thiếu link</title></item>
      <item><title>Link lạ</title><link>javascript:alert(1)</link></item>
    </channel></rss>`;
    const items = parseFeed(rss);
    expect(items.map((i) => i.title)).toEqual(["Giá vàng & USD tăng", "Phó thủ tướng yêu cầu Ông – bà"]);
    expect(items[0]).toMatchObject({ snippet: "Nội dung chính", url: "https://a.vn/1" });
  });

  it("reads Atom entries and honours the item limit", () => {
    const atom = `<feed><entry><title>Tin Atom</title><link rel="alternate" href="https://b.com/x?a=1&amp;b=2"/><updated>2026-11-27T10:00:00Z</updated><summary>Tóm tắt</summary></entry></feed>`;
    expect(parseFeed(atom).map((i) => [i.title, i.url, i.snippet])).toEqual([["Tin Atom", "https://b.com/x?a=1&b=2", "Tóm tắt"]]);
    const many = "<rss>" + Array.from({ length: 10 }, (_, i) => `<item><title>t${i}</title><link>https://x.vn/${i}</link></item>`).join("") + "</rss>";
    expect(parseFeed(many, 3)).toHaveLength(3);
  });
});

const NOW = T("2026-11-28T00:00:00Z");
const item = (title: string, url: string, hoursAgo: number) => ({ title, url, snippet: "", publishedAt: NOW - hoursAgo * 3_600_000 });

describe("buildCandidates", () => {
  it("drops old, future, undated and duplicate-url items and strips the Reuters suffix", () => {
    const reuters = { publisher: "Reuters", lang: "en" as const };
    const c = buildCandidates(
      [
        { feed: reuters, items: [item("Oil jumps - Reuters", "https://x.com/a?utm=1", 2), item("Too old", "https://x.com/old", 100), item("Future", "https://x.com/f", -5), item("Oil again", "https://x.com/a?utm=2", 1)] },
        { feed: { publisher: "BBC", lang: "en" }, items: [item("Other", "https://bbc.com/o", 3), { ...item("No date", "https://bbc.com/n", 0), publishedAt: 0 }] },
      ],
      { now: NOW, maxAgeHours: 30 },
    );
    expect(c.map((x) => x.title).sort()).toEqual(["Oil again", "Other"].sort()); // trùng link: giữ bài đến trước trong nguồn đã sắp mới nhất
    expect(buildCandidates([{ feed: reuters, items: [item("Oil jumps - Reuters", "https://x.com/z", 2)] }], { now: NOW, maxAgeHours: 30 })[0].title).toBe("Oil jumps");
  });
});

const cand = (publisher: string, title: string, hoursAgo = 1, extra: Partial<Candidate> = {}): Candidate => ({
  publisher,
  lang: "vi",
  title,
  url: `https://${publisher.toLowerCase().replace(/\W/g, "")}.vn/${encodeURIComponent(title).slice(0, 30)}`,
  snippet: "",
  publishedAt: NOW - hoursAgo * 3_600_000,
  ...extra,
});

describe("sameEvent / pickStories", () => {
  it("recognises the same event worded differently, and not different ones", () => {
    const toks = (s: string) => new Set(s.toLowerCase().split(/\s+/));
    expect(sameEvent(toks("moody nâng xếp hạng tín nhiệm việt nam ba1"), toks("moody nâng hạng tín nhiệm quốc gia việt nam lên ba1"))).toBe(true);
    expect(sameEvent(toks("moody nâng xếp hạng tín nhiệm việt nam"), toks("giá vàng tăng mạnh phiên sáng nay"))).toBe(false);
  });

  it("groups articles of different publishers, ranks by number of publishers and links every source", () => {
    const list = [
      cand("VnExpress", "Moody's nâng xếp hạng tín nhiệm quốc gia của Việt Nam lên Ba1", 5, { snippet: "Ngày 27/11, Moody's nâng xếp hạng tín nhiệm của Việt Nam lên Ba1 với triển vọng ổn định." }),
      cand("Tuổi Trẻ", "Moody's nâng hạng tín nhiệm quốc gia Việt Nam lên Ba1", 4),
      cand("CafeF", "Moody's nâng xếp hạng tín nhiệm Việt Nam lên mức Ba1, triển vọng ổn định", 3),
      cand("Dân trí", "Cầu thủ ghi bàn quyết định trận chung kết giải trẻ", 1),
      cand("VnExpress", "Thời tiết miền Bắc chuyển lạnh vào cuối tuần này", 2),
      cand("Tuổi Trẻ", "Hà Nội khởi công tuyến đường vành đai mới dài mười cây số", 1),
    ];
    const out = pickStories(list, 5);
    expect(out[0].publishers).toBe(3);
    expect(out[0].sources.map((s) => s.publisher).sort()).toEqual(["CafeF", "Tuổi Trẻ", "VnExpress"]);
    expect(out[0].summary).toContain("Ba1"); // dùng đúng mô tả của báo, không do máy viết
    expect(out.slice(1).every((s) => s.publishers === 1)).toBe(true);
    expect(pickStories(list, 1)).toHaveLength(1);
  });

  it("never merges two articles of the same publisher, nor different languages", () => {
    const out = pickStories(
      [
        cand("VnExpress", "Quốc hội thảo luận dự án luật đất đai sửa đổi lần này", 3),
        cand("VnExpress", "Quốc hội thảo luận dự án luật đất đai sửa đổi lần hai", 2),
        cand("BBC", "Quốc hội thảo luận dự án luật đất đai sửa đổi lần này", 1, { lang: "en" }),
      ],
      5,
    );
    expect(out).toHaveLength(3);
    expect(out.every((s) => s.publishers === 1)).toBe(true);
  });

  it("skips promotions and too-short headlines, prefers Vietnamese for single-source stories, and caps 2 single stories per publisher", () => {
    const out = pickStories(
      [
        cand("The Verge", "The absolute best Black Friday deals we found", 1, { lang: "en" }),
        cand("BBC", "Tech Now", 1, { lang: "en" }),
        cand("BBC", "Nvidia pauses chip shipments to Southeast Asia", 0.5, { lang: "en" }),
        cand("VnExpress", "Samsung giảm sản xuất dòng Galaxy A trong năm tới", 6),
        cand("VnExpress", "Tiết lộ đầu tiên về hệ điều hành mới của Apple", 5),
        cand("VnExpress", "Tin tặc xâm nhập hệ thống đám mây của quân đội Mỹ", 4),
      ],
      6,
    );
    const titles = out.map((s) => s.title);
    expect(titles.some((t) => /Black Friday|Tech Now/.test(t))).toBe(false);
    expect(out.filter((s) => s.sources[0].publisher === "VnExpress")).toHaveLength(2);
    expect(titles[0]).toMatch(/Samsung|Apple|Tin tặc/); // tiếng Việt lên trước
    expect(titles).toContain("Nvidia pauses chip shipments to Southeast Asia");
  });
});

describe("clip / isDueForAuto", () => {
  it("clips at a sentence or word boundary", () => {
    expect(clip("Ngắn gọn.", 50)).toBe("Ngắn gọn.");
    expect(clip("Câu một khá dài ở đây. Câu hai sẽ bị cắt bỏ hoàn toàn vì quá dài rồi", 30)).toBe("Câu một khá dài ở đây.");
    expect(clip("một hai ba bốn năm sáu bảy tám chín mười", 20).endsWith("…")).toBe(true);
  });

  it("is due only after 07:00 Vietnam time, when today has not run, nothing is running and the last try was 30+ minutes ago", () => {
    const at = (iso: string) => T(iso); // 06:30 VN = 23:30 UTC hôm trước
    const base = { lastRunDate: "2026-11-27", lastRunAtMs: 0, running: false };
    expect(isDueForAuto(base, at("2026-11-27T23:30:00Z"))).toBe(false); // 06:30 ngày 28: chưa đến giờ
    expect(isDueForAuto(base, at("2026-11-28T00:05:00Z"))).toBe(true); // 07:05 ngày 28
    expect(isDueForAuto({ ...base, lastRunDate: "2026-11-28" }, at("2026-11-28T00:05:00Z"))).toBe(false); // hôm nay đã xong
    expect(isDueForAuto({ ...base, running: true }, at("2026-11-28T00:05:00Z"))).toBe(false);
    expect(isDueForAuto({ ...base, lastRunAtMs: at("2026-11-28T00:00:00Z") }, at("2026-11-28T00:05:00Z"))).toBe(false); // vừa thử 5 phút trước
  });
});
