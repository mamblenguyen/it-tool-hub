// Bản tin: mỗi sáng đọc RSS các báo trong danh sách nguồn (do hub giữ), nhờ Claude gom tin cùng sự kiện, chọn tin nổi bật và
// tóm tắt tiếng Việt, rồi gửi lên hub. Link bài gốc luôn lấy từ RSS, không bao giờ do Claude viết.
import fs from "node:fs";

const VN_OFFSET_MS = 7 * 3_600_000;
export const vnDate = (ms) => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
export const vnClock = (ms) => new Date(ms + VN_OFFSET_MS).toISOString().slice(11, 16);

/* ---------- đọc RSS / Atom ---------- */

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
      }
      return ENT[e.toLowerCase()] ?? m;
    });
}
const plain = (s) => decode(decode(s)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function tag(block, names) {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"));
    if (m && m[1].trim()) return m[1];
  }
  return "";
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const zoneMs = (z) => {
  if (!z) return VN_OFFSET_MS; // không ghi múi giờ: coi là giờ Việt Nam
  if (/^(z|gmt|ut|utc)$/i.test(z)) return 0;
  const m = z.match(/^([+-])(\d{2}):?(\d{2})?$/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) * 60_000 : VN_OFFSET_MS;
};

/** Hiểu các kiểu ngày của báo: RFC 822 (năm 2 hoặc 4 chữ số, múi giờ +07 / +0700 / GMT), ISO 8601, và "11/27/2026 5:25:00 PM". Trả 0 nếu không hiểu. */
export function parseFeedDate(s) {
  if (!s) return 0;
  s = decode(s).trim();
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

/** RSS 2.0 và Atom → [{title, url, snippet, publishedAt}]. Bỏ mục thiếu tiêu đề hoặc link http(s). */
export function parseFeed(xml) {
  const out = [];
  const blocks = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];
  for (const b of blocks) {
    const title = plain(tag(b, ["title"]));
    let url = plain(tag(b, ["link"]));
    if (!/^https?:\/\//i.test(url)) {
      const href = b.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i);
      url = href ? decode(href[1]).trim() : "";
    }
    if (!title || !/^https?:\/\//i.test(url)) continue;
    const snippet = plain(tag(b, ["description", "summary", "content:encoded", "content"])).slice(0, 400);
    const publishedAt = parseFeedDate(plain(tag(b, ["pubDate", "published", "updated", "dc:date"])));
    out.push({ title, url, snippet, publishedAt });
  }
  return out;
}

async function fetchFeed(url) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; HubNewsBot/1.0)", accept: "application/rss+xml, application/xml, text/xml, */*" }, redirect: "follow", signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).slice(0, 3_000_000);
}

/* ---------- chọn tin ---------- */

const stripPublisherSuffix = (title) => title.replace(/\s+[-–|]\s+(?:Reuters|BBC[^-|]*|The Verge|TechCrunch)\s*$/i, "").trim() || title;

/** Gom các bài mới của một chuyên ngành thành danh sách đánh số để đưa cho Claude (cũng là danh sách duy nhất link được phép dùng). */
export function buildCandidates(results, { now, maxAgeHours, perFeed = 25, cap = 90 }) {
  const seen = new Set();
  const all = [];
  for (const { feed, items } of results) {
    const fresh = items
      .filter((i) => i.publishedAt > 0 && i.publishedAt <= now + 3_600_000 && now - i.publishedAt <= maxAgeHours * 3_600_000)
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, perFeed);
    for (const i of fresh) {
      const key = i.url.replace(/[?#].*$/, "").replace(/\/+$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ publisher: feed.publisher, lang: feed.lang, title: stripPublisherSuffix(i.title), url: i.url, snippet: i.snippet, publishedAt: i.publishedAt });
    }
  }
  // mới nhất trước, nhưng giữ cân bằng giữa các báo khi phải cắt bớt
  all.sort((a, b) => b.publishedAt - a.publishedAt);
  if (all.length <= cap) return all;
  const per = new Map();
  const kept = [];
  const limit = Math.max(4, Math.ceil(cap / new Set(all.map((x) => x.publisher)).size));
  for (const x of all) {
    const n = per.get(x.publisher) ?? 0;
    if (n >= limit) continue;
    per.set(x.publisher, n + 1);
    kept.push(x);
    if (kept.length >= cap) break;
  }
  return kept;
}

export function buildPrompt(categoryName, candidates, n, now) {
  const lines = candidates.map((c, i) => `[${i + 1}] ${c.publisher} | ${vnClock(c.publishedAt)} | ${c.lang === "vi" ? "" : `(${c.lang}) `}${c.title}${c.snippet ? ` — ${c.snippet.slice(0, 220)}` : ""}`).join("\n");
  return `Bạn là biên tập viên bản tin buổi sáng. Hôm nay là ${vnDate(now)} (giờ Việt Nam). Chuyên ngành: "${categoryName}".
Dưới đây là các bài mới từ những báo chính thống, mỗi dòng đánh số [n]. Một số bài bằng tiếng Anh/Nhật.

${lines}

Nhiệm vụ: chọn tối đa ${n} sự kiện NỔI BẬT và QUAN TRỌNG NHẤT của chuyên ngành, gom các bài cùng nói về một sự kiện vào một mục.
Cách chọn: ưu tiên sự kiện được NHIỀU báo khác nhau đưa tin, có tác động rộng, có tính thời sự trong ngày. Bỏ tin giật gân, giải trí, quảng cáo, mẹo vặt, tin đã cũ. Nếu không đủ ${n} sự kiện đáng chú ý thì chọn ít hơn, không độn thêm.

Quy tắc về ĐỘ CHÍNH XÁC (bắt buộc):
- Chỉ dùng thông tin có trong tiêu đề và đoạn mô tả ở trên. Không thêm số liệu, tên người, nguyên nhân, bối cảnh hay dự đoán mà các dòng trên không nói.
- Nếu các báo nói khác nhau về một con số hoặc chi tiết, hãy nêu đúng như vậy ("theo VnExpress… còn Tuổi Trẻ…") hoặc bỏ chi tiết đó.
- Mục chỉ có tiêu đề thì tóm tắt ngắn đúng theo tiêu đề, không suy diễn.
- Viết tiếng Việt tự nhiên, trung lập, không bình luận; tên riêng và thuật ngữ giữ nguyên gốc khi cần.
- "items" chỉ chứa số thứ tự [n] của các bài thật sự nói về sự kiện đó; mỗi số chỉ xuất hiện ở một mục.

Trả lời bằng ĐÚNG MỘT khối \`\`\`json, sắp theo mức độ quan trọng giảm dần, theo mẫu:
{"stories":[{"title":"tiêu đề tiếng Việt ngắn gọn, trung lập (tối đa 120 ký tự)","summary":"2-3 câu tóm tắt tiếng Việt","items":[3,7]}]}
Không dùng công cụ nào, không đọc file, chỉ trả lời từ dữ liệu trên.`;
}

const nums = (s) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => x.replace(/[.,]/g, "")).filter((x) => x.length >= 3);

/**
 * Giữ lại các câu mà mọi con số (từ 3 chữ số, vd. 2026, 150, 1,5 → 15) đều có trong các bài nguồn. Câu có số lạ bị bỏ vì có thể
 * là số do AI bịa. Bỏ hết thì trả chuỗi rỗng để nơi gọi dùng đoạn mô tả gốc.
 */
export function groundSummary(summary, sourceText) {
  const known = new Set(nums(sourceText));
  const sentences = summary.split(/(?<=[.!?…])\s+/).filter(Boolean);
  return sentences.filter((s) => nums(s).every((n) => known.has(n))).join(" ").trim();
}

/** Kiểm tra JSON Claude trả về với danh sách ứng viên; chỉ giữ tin có nguồn thật. Link/nguồn luôn lấy từ `candidates`. */
export function validateStories(parsed, candidates, n) {
  const stories = Array.isArray(parsed?.stories) ? parsed.stories : [];
  const used = new Set();
  const out = [];
  for (const s of stories) {
    if (out.length >= n) break;
    const title = typeof s?.title === "string" ? s.title.trim().slice(0, 300) : "";
    const idx = (Array.isArray(s?.items) ? s.items : [])
      .map((x) => Number(x))
      .filter((x) => Number.isInteger(x) && x >= 1 && x <= candidates.length && !used.has(x));
    if (!title || idx.length === 0) continue;
    idx.forEach((x) => used.add(x));
    const picked = [...new Set(idx)].map((x) => candidates[x - 1]).sort((a, b) => a.publishedAt - b.publishedAt);
    const perPub = new Map();
    const sources = [];
    for (const c of picked) {
      const k = perPub.get(c.publisher) ?? 0;
      if (k >= 2 || sources.length >= 10) continue; // tối đa 2 bài mỗi báo
      perPub.set(c.publisher, k + 1);
      sources.push({ publisher: c.publisher, title: c.title.slice(0, 400), url: c.url, publishedAt: c.publishedAt });
    }
    const text = picked.map((c) => `${c.title} ${c.snippet}`).join(" ");
    let summary = groundSummary(typeof s?.summary === "string" ? s.summary.trim().slice(0, 1400) : "", text);
    if (!summary) summary = (picked.find((c) => c.snippet)?.snippet ?? picked[0].title).slice(0, 400); // không tóm tắt được an toàn: dùng nguyên đoạn mô tả của báo
    out.push({ title, summary, sources });
  }
  return out;
}

export function parseJsonBlock(text) {
  for (const b of [...text.matchAll(/```json\s*([\s\S]*?)```/g)].reverse()) {
    try {
      return JSON.parse(b[1]);
    } catch {}
  }
  try {
    const i = text.indexOf("{");
    const j = text.lastIndexOf("}");
    return i >= 0 && j > i ? JSON.parse(text.slice(i, j + 1)) : null;
  } catch {
    return null;
  }
}

/* ---------- vòng chạy ---------- */

/**
 * post(body) → JSON của hub; claude(opts) = runClaudeFailover; workDir = thư mục trống để chạy Claude (không có mã nguồn nào để đọc).
 * Mỗi 30 giây hỏi hub: đến giờ (hoặc người dùng bấm "Cập nhật ngay") thì chạy.
 */
export function startNews({ post, claude, workDir, log = console.log, intervalMs = 30_000, fetchText = fetchFeed }) {
  fs.mkdirSync(workDir, { recursive: true });
  let busy = false;
  let retryAt = 0;
  const doneToday = new Set(); // "yyyy-mm-dd:categoryId": chuyên ngành đã xong, lần thử lại chỉ làm phần còn thiếu

  async function runCategory(cat, cfg, date, now) {
    const results = await Promise.all(
      cat.feeds.map(async (feed) => {
        try {
          const items = parseFeed(await fetchText(feed.url));
          return { feed, items, ok: items.length > 0, error: items.length ? "" : "Không có bài nào trong nguồn" };
        } catch (e) {
          return { feed, items: [], ok: false, error: String(e?.message ?? e).slice(0, 200) };
        }
      }),
    );
    await post({ op: "feed_report", feeds: results.map((r) => ({ id: r.feed.id, ok: r.ok, count: r.items.length, error: r.error })) });

    const candidates = buildCandidates(results, { now, maxAgeHours: cfg.maxAgeHours });
    if (candidates.length === 0) throw new Error("không có bài mới nào từ các nguồn (giữ nguyên tin cũ)");

    const r = await claude({
      id: `scan-news-${cat.id}`,
      cwd: workDir,
      prompt: buildPrompt(cat.name, candidates, cfg.perCategory, now),
      allowed: ["Read"],
      disallowed: ["Bash", "Edit", "Write", "WebFetch", "WebSearch"],
      permissionMode: "default",
      timeoutMs: 10 * 60_000,
    });
    if (!r.ok) throw new Error(r.limited ? "Claude hết hạn mức" : `Claude lỗi: ${String(r.text).slice(0, 150)}`);
    const stories = validateStories(parseJsonBlock(r.text), candidates, cfg.perCategory);
    if (stories.length === 0) throw new Error("Claude không trả về tin hợp lệ (giữ nguyên tin cũ)");
    await post({ op: "category_done", date, categoryId: cat.id, items: stories });
    return stories.length;
  }

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const s = await post({ op: "sync" });
      const now = Date.now();
      const today = vnDate(now);
      const timeOk = /^\d{2}:\d{2}$/.test(s.config.time) ? s.config.time : "07:00";
      const due = s.config.enabled !== false && s.lastRunDate !== today && vnClock(now) >= timeOk && now >= retryAt;
      if (s.running || !(s.runRequested || due) || s.categories.length === 0) return;
      if (!(await post({ op: "run_start" })).ok) return;

      const manual = s.runRequested;
      const date = today;
      let saved = 0;
      const failures = [];
      for (const cat of s.categories) {
        if (!manual && doneToday.has(`${date}:${cat.id}`)) continue;
        try {
          const n = await runCategory(cat, s.config, date, now);
          doneToday.add(`${date}:${cat.id}`);
          saved += n;
          log(`[news] ${cat.name}: ${n} tin`);
        } catch (e) {
          failures.push(`${cat.name}: ${String(e?.message ?? e)}`);
          log(`[news] ${cat.name} lỗi: ${e?.message ?? e}`);
        }
      }
      // xong hết thì ghi nhận cả ngày; còn lỗi thì thử lại sau 30 phút (chỉ phần lỗi)
      if (failures.length) retryAt = Date.now() + 30 * 60_000;
      else retryAt = 0;
      await post({ op: "run_done", date, markDone: failures.length === 0, error: failures.join(" · ").slice(0, 500), summary: `${saved} tin mới` });
      for (const k of [...doneToday]) if (!k.startsWith(date)) doneToday.delete(k);
    } catch (e) {
      log(`[news] ${e?.message ?? e}`);
    } finally {
      busy = false;
    }
  }

  setTimeout(tick, 5_000);
  const timer = setInterval(tick, intervalMs);
  return { tick, stop: () => clearInterval(timer) };
}
