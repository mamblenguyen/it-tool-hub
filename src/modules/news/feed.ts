/**
 * Đọc RSS/Atom và gom bài cùng sự kiện. Toàn bộ là hàm thuần (không đụng mạng, không đụng database) nên test được.
 * Bản tin không dùng AI: tin nổi bật được chọn theo số báo cùng đưa tin, nội dung hiển thị là tiêu đề + đoạn mô tả do chính báo viết.
 */
import type { Lang } from "./model";

const VN_OFFSET_MS = 7 * 3_600_000;

/* ---------- đọc RSS / Atom ---------- */

export type FeedItem = { title: string; url: string; snippet: string; publishedAt: number };

// Một số báo mã hóa chữ có dấu thành &aacute; &ecirc;… (tên thực thể Latin-1, phân biệt hoa/thường)
const LATIN1 = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml".split(" ");
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•" };
LATIN1.forEach((name, i) => (ENT[name] = String.fromCharCode(160 + i)));
ENT.nbsp = " ";
function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
      }
      return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
    });
}
const plain = (s: string) => decode(decode(s)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function tag(block: string, names: string[]): string {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"));
    if (m && m[1].trim()) return m[1];
  }
  return "";
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/** Độ lệch múi giờ (ms) so với UTC; không ghi múi giờ thì coi là giờ Việt Nam */
function zoneMs(z: string | undefined): number {
  if (!z) return VN_OFFSET_MS;
  if (/^(z|gmt|ut|utc)$/i.test(z)) return 0;
  const m = z.match(/^([+-])(\d{2}):?(\d{2})?$/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) * 60_000 : VN_OFFSET_MS;
}

/** Hiểu các kiểu ngày của báo: RFC 822 (năm 2 hoặc 4 chữ số, múi giờ +07 / +0700 / GMT), ISO 8601 và "11/27/2026 5:25:00 PM". Trả 0 nếu không hiểu. */
export function parseFeedDate(input: string): number {
  if (!input) return 0;
  const s = decode(input).trim();
  let m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(Z|GMT|UTC?|[+-]\d{2}(?::?\d{2})?)?/);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase()];
    if (mon === undefined) return 0;
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return Date.UTC(year, mon, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0)) - zoneMs(m[7]);
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)) - zoneMs(m[7]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (m) {
    let h = Number(m[4]);
    if (m[7]) h = (h % 12) + (m[7].toUpperCase() === "PM" ? 12 : 0);
    return Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h, Number(m[5]), Number(m[6] || 0)) - VN_OFFSET_MS;
  }
  return 0;
}

/** RSS 2.0 và Atom → danh sách bài. Bỏ mục thiếu tiêu đề hoặc không có link http(s). `limit`: chỉ đọc chừng này mục đầu (nguồn mới nhất xếp trước). */
export function parseFeed(xml: string, limit = 200): FeedItem[] {
  const out: FeedItem[] = [];
  const blocks = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];
  for (const b of blocks.slice(0, limit)) {
    const title = plain(tag(b, ["title"]));
    let url = plain(tag(b, ["link"]));
    if (!/^https?:\/\//i.test(url)) {
      const href = b.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i);
      url = href ? decode(href[1]).trim() : "";
    }
    if (!title || !/^https?:\/\//i.test(url)) continue;
    const snippet = plain(tag(b, ["description", "summary", "content:encoded", "content"])).slice(0, 600);
    out.push({ title, url, snippet, publishedAt: parseFeedDate(plain(tag(b, ["pubDate", "published", "updated", "dc:date"]))) });
  }
  return out;
}

/* ---------- bài ứng viên ---------- */

export type Candidate = { publisher: string; lang: Lang; title: string; url: string; snippet: string; publishedAt: number };

/** Google News gắn thêm " - Reuters" vào cuối tiêu đề */
const stripSuffix = (title: string) => title.replace(/\s+[-–|]\s+(?:Reuters|BBC[^-|]*|The Verge|TechCrunch)\s*$/i, "").trim() || title;

/** Chỉ giữ bài có ngày, không ở tương lai và không cũ hơn `maxAgeHours`; bỏ bài trùng link (kể cả khác tham số theo dõi). */
export function buildCandidates(results: { feed: { publisher: string; lang: Lang }; items: FeedItem[] }[], opts: { now: number; maxAgeHours: number; perFeed?: number }): Candidate[] {
  const seen = new Set<string>();
  const all: Candidate[] = [];
  for (const { feed, items } of results) {
    const fresh = items
      .filter((i) => i.publishedAt > 0 && i.publishedAt <= opts.now + 3_600_000 && opts.now - i.publishedAt <= opts.maxAgeHours * 3_600_000)
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, opts.perFeed ?? 40);
    for (const i of fresh) {
      const key = i.url.replace(/[?#].*$/, "").replace(/\/+$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ publisher: feed.publisher, lang: feed.lang, title: stripSuffix(i.title), url: i.url, snippet: i.snippet, publishedAt: i.publishedAt });
    }
  }
  return all;
}

/* ---------- gom bài cùng sự kiện ---------- */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// từ nối / từ quá phổ biến không giúp nhận ra cùng một sự kiện
const STOP = new Set(
  ("va la cua cho trong voi cac nhung mot duoc khong nay do da se de tu den ve o khi nguoi co bi cung nhu sau truoc nam ngay thang hom qua tai theo can len xuong ra vao lai " +
    "gi sao the nao nhat van con hon rat nhieu it hang moi tin bao " +
    "the a an of to in for and on at is are was were be by with from as it its that this has have will after over new says say said")
    .split(" "),
);

const tokensOf = (s: string): Set<string> => new Set(norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)));

/** Hai tiêu đề có cùng sự kiện không: chung ít nhất 3 từ khóa và (Jaccard ≥ 0.45, hoặc tiêu đề ngắn nằm gần trọn trong tiêu đề dài). */
export function sameEvent(a: Set<string>, b: Set<string>): boolean {
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  if (inter < 3) return false;
  const union = a.size + b.size - inter;
  return inter / union >= 0.45 || inter / Math.min(a.size, b.size) >= 0.75;
}

// tin không đáng làm "nổi bật": khuyến mãi, tiêu đề quá ngắn/chung chung
const LOW_VALUE = /black friday|cyber monday|deals?|coupon|promo code|giảm giá|khuyến mãi|mã giảm|tử vi|xổ số|horoscope|quiz|podcast|newsletter|tech now|bảng giá|giá vàng hôm nay|giá xăng hôm nay/i;
const worthy = (c: Candidate) => tokensOf(c.title).size >= 3 && !LOW_VALUE.test(c.title);

export type Story = { title: string; summary: string; lang: Lang; publishers: number; sources: { publisher: string; title: string; url: string; publishedAt: number; lang: Lang }[] };

/** Cắt ở ranh giới câu hoặc từ, tối đa `max` ký tự */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (stop > max * 0.5) return cut.slice(0, stop + 1);
  return cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : max).trimEnd() + "…";
}

/** Đoạn mô tả của báo, bỏ phần lặp lại tiêu đề; rỗng nếu không có gì thêm */
function descriptionOf(c: Candidate): string {
  let d = c.snippet.trim();
  if (norm(d).startsWith(norm(c.title)) ) d = d.slice(c.title.length).replace(/^[\s\-–:.…]+/, "");
  return norm(d).length >= 20 ? d : "";
}

/**
 * Gom các bài cùng sự kiện (chỉ gộp bài của các báo KHÁC nhau, cùng ngôn ngữ) rồi chọn `n` tin nổi bật:
 * nhiều báo cùng đưa tin trước, bằng nhau thì tin mới hơn. Các chỗ còn lại lấy tin mới nhất, tối đa 2 tin mỗi báo để không bị một báo lấn át.
 */
export function pickStories(all: Candidate[], n: number): Story[] {
  const candidates = all.filter(worthy);
  const toks = candidates.map((c) => tokensOf(c.title));
  const parent = candidates.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const members = (root: number) => candidates.filter((_, i) => find(i) === root);

  // gộp từng cặp; không gộp nếu nhóm kết quả sẽ có hai bài cùng một báo (tránh một báo đăng nhiều bài làm phồng số báo đưa tin)
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      if (candidates[i].lang !== candidates[j].lang || candidates[i].publisher === candidates[j].publisher) continue;
      const ri = find(i);
      const rj = find(j);
      if (ri === rj || !sameEvent(toks[i], toks[j])) continue;
      const pubs = new Set(members(ri).map((c) => c.publisher));
      if (members(rj).some((c) => pubs.has(c.publisher))) continue;
      parent[rj] = ri;
    }
  }

  const groups = new Map<number, Candidate[]>();
  candidates.forEach((c, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), c]);
  });

  const stories: Story[] = [...groups.values()].map((g) => {
    const sorted = [...g].sort((a, b) => a.publishedAt - b.publishedAt);
    // bài đại diện: bài có đoạn mô tả đầy đủ nhất (hiển thị đúng chữ của báo đó)
    const rep = [...g].sort((a, b) => descriptionOf(b).length - descriptionOf(a).length || a.publishedAt - b.publishedAt)[0];
    return {
      title: rep.title,
      summary: clip(descriptionOf(rep), 320),
      lang: rep.lang,
      publishers: new Set(g.map((c) => c.publisher)).size,
      sources: sorted.slice(0, 10).map((c) => ({ publisher: c.publisher, title: c.title.slice(0, 400), url: c.url, publishedAt: c.publishedAt, lang: c.lang })),
    };
  });
  const newest = (s: Story) => Math.max(...s.sources.map((x) => x.publishedAt));
  // nhiều báo trước; tin một nguồn thì ưu tiên tiếng Việt (bài tiếng Anh không có bản dịch), rồi tin mới hơn
  stories.sort((a, b) => b.publishers - a.publishers || (a.publishers === 1 ? Number(b.lang === "vi") - Number(a.lang === "vi") : 0) || newest(b) - newest(a));

  const out: Story[] = [];
  const perPub = new Map<string, number>();
  for (const s of stories) {
    if (out.length >= n) break;
    if (s.publishers === 1) {
      const p = s.sources[0].publisher;
      if ((perPub.get(p) ?? 0) >= 2) continue;
      perPub.set(p, (perPub.get(p) ?? 0) + 1);
    }
    out.push(s);
  }
  return out;
}
