import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { buildCandidates, groundSummary, parseFeed, parseFeedDate, startNews, validateStories, vnDate } from "../news.mjs";

const T = (iso) => Date.parse(iso);

test("parseFeedDate understands the date formats of the real feeds", () => {
  const want = T("2026-11-27T10:28:17Z"); // 17:28:17 giờ Việt Nam
  assert.equal(parseFeedDate("Fri, 27 Nov 2026 17:28:17 +07"), want);
  assert.equal(parseFeedDate("Fri, 27 Nov 2026 17:28:17 +0700"), want);
  assert.equal(parseFeedDate("Fri, 27 Nov 26 17:28:17 +0700"), want); // CafeF, Thanh Niên: năm 2 chữ số
  assert.equal(parseFeedDate("Fri, 27 Nov 2026 10:28:17 GMT"), want); // Google News
  assert.equal(parseFeedDate("2026-11-27T10:28:17Z"), want);
  assert.equal(parseFeedDate("2026-11-27T17:28:17+07:00"), want);
  assert.equal(parseFeedDate("11/27/2026 5:28:17 PM"), want); // Báo Chính phủ: giờ Việt Nam
  assert.equal(parseFeedDate("Fri, 27 Nov 2026 17:28:17"), want); // không ghi múi giờ = giờ Việt Nam
  assert.equal(parseFeedDate("không phải ngày"), 0);
  assert.equal(parseFeedDate(""), 0);
});

test("parseFeed reads RSS with CDATA, entities, html and Atom links", () => {
  const rss = `<rss><channel><title>x</title>
    <item><title><![CDATA[Giá vàng &amp; USD tăng]]></title><link>https://a.vn/1</link><description><![CDATA[<p>Nội dung <b>chính</b></p>]]></description><pubDate>Fri, 27 Nov 2026 17:00:00 +0700</pubDate></item>
    <item><title>Thiếu link</title></item>
    <item><title>Link lạ</title><link>javascript:alert(1)</link></item>
  </channel></rss>`;
  const items = parseFeed(rss);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Giá vàng & USD tăng");
  assert.equal(items[0].snippet, "Nội dung chính");
  assert.equal(items[0].url, "https://a.vn/1");
  const atom = `<feed><entry><title>Tin Atom</title><link rel="alternate" href="https://b.com/x?a=1&amp;b=2"/><updated>2026-11-27T10:00:00Z</updated><summary>Tóm tắt</summary></entry></feed>`;
  assert.deepEqual(parseFeed(atom).map((i) => [i.title, i.url, i.snippet]), [["Tin Atom", "https://b.com/x?a=1&b=2", "Tóm tắt"]]);
});

const NOW = T("2026-11-28T00:00:00Z");
const item = (title, url, hoursAgo, extra = {}) => ({ title, url, snippet: "", publishedAt: NOW - hoursAgo * 3_600_000, ...extra });

test("buildCandidates drops old, future and duplicate-url items and strips the Reuters suffix", () => {
  const feed = { publisher: "Reuters (qua Google News)", lang: "en" };
  const c = buildCandidates(
    [
      { feed, items: [item("Oil jumps - Reuters", "https://x.com/a?utm=1", 2), item("Too old", "https://x.com/old", 100), item("Future", "https://x.com/f", -5), item("Oil jumps again", "https://x.com/a?utm=2", 1)] },
      { feed: { publisher: "BBC", lang: "en" }, items: [item("Other", "https://bbc.com/o", 3), item("No date", "https://bbc.com/n", 0, { publishedAt: 0 })] },
    ],
    { now: NOW, maxAgeHours: 30 },
  );
  assert.equal(c.length, 2);
  assert.ok(c.some((x) => x.title === "Oil jumps again"), "trùng link: giữ bài mới hơn");
  assert.ok(!c.some((x) => x.title === "Oil jumps"));
  assert.equal(buildCandidates([{ feed, items: [item("Oil jumps - Reuters", "https://x.com/z", 2)] }], { now: NOW, maxAgeHours: 30 })[0].title, "Oil jumps");
  assert.ok(!c.some((x) => ["Too old", "Future", "No date"].includes(x.title)));
});

test("groundSummary removes sentences whose numbers are not in the sources", () => {
  const src = "Giá vàng tăng lên 85,5 triệu đồng mỗi lượng vào năm 2026";
  assert.equal(groundSummary("Giá vàng tăng lên 85,5 triệu đồng. Dự kiến đạt 120 triệu cuối năm.", src), "Giá vàng tăng lên 85,5 triệu đồng.");
  assert.equal(groundSummary("Tăng 999 điểm.", src), "");
  assert.equal(groundSummary("Không có số liệu nào cả.", src), "Không có số liệu nào cả.");
});

test("validateStories only keeps real sources and takes links from the candidates, never from Claude", () => {
  const cands = [
    { publisher: "VnExpress", title: "A", url: "https://vnexpress.net/a", snippet: "mô tả A 2026", publishedAt: 1 },
    { publisher: "Tuổi Trẻ", title: "A2", url: "https://tuoitre.vn/a", snippet: "", publishedAt: 2 },
    { publisher: "BBC", title: "B", url: "https://bbc.com/b", snippet: "", publishedAt: 3 },
  ];
  const parsed = {
    stories: [
      { title: "Sự kiện A", summary: "Tóm tắt A năm 2026.", items: [1, 2, 99, "x", 2], url: "https://evil.example" },
      { title: "Trùng chỉ số", summary: "x", items: [1] }, // số 1 đã dùng ở mục trước
      { title: "", summary: "x", items: [3] }, // thiếu tiêu đề
      { title: "Không nguồn", summary: "x", items: [50] },
      { title: "Sự kiện B", summary: "Tăng 777 điểm.", items: [3] }, // số lạ → dùng nguyên tiêu đề của báo
    ],
  };
  const out = validateStories(parsed, cands, 5);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].sources.map((s) => s.url), ["https://vnexpress.net/a", "https://tuoitre.vn/a"]);
  assert.equal(out[0].summary, "Tóm tắt A năm 2026.");
  assert.equal(out[1].summary, "B");
  assert.equal(validateStories(parsed, cands, 1).length, 1);
  assert.deepEqual(validateStories(null, cands, 3), []);
});

test("startNews runs one category end to end and reports to the hub", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-"));
  const calls = [];
  const rss = (t, u) => `<rss><channel><item><title>${t}</title><link>${u}</link><description>Chi tiết ${t}</description><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item></channel></rss>`;
  const post = async (b) => {
    calls.push(b);
    if (b.op === "sync")
      return {
        config: { time: "00:00", perCategory: 3, maxAgeHours: 30 },
        lastRunDate: "",
        runRequested: false,
        running: false,
        categories: [{ id: "c1", name: "Công nghệ", feeds: [{ id: "f1", publisher: "VnExpress", url: "https://f1", lang: "vi" }, { id: "f2", publisher: "Hỏng", url: "https://f2", lang: "vi" }] }],
      };
    if (b.op === "run_start") return { ok: true };
    return { ok: true };
  };
  const claude = async ({ prompt, allowed }) => {
    assert.deepEqual(allowed, ["Read"]);
    assert.match(prompt, /\[1\] VnExpress/);
    return { ok: true, text: 'xong\n```json\n{"stories":[{"title":"Tin 1","summary":"Chi tiết một.","items":[1]}]}\n```' };
  };
  const fetchText = async (u) => {
    if (u === "https://f2") throw new Error("HTTP 404");
    return rss("Bài một", "https://vnexpress.net/1");
  };
  const n = startNews({ post, claude, workDir: dir, fetchText, log: () => {}, intervalMs: 3_600_000 });
  await n.tick();
  n.stop();
  const report = calls.find((c) => c.op === "feed_report");
  assert.deepEqual(report.feeds.map((f) => [f.id, f.ok]), [["f1", true], ["f2", false]]);
  const done = calls.find((c) => c.op === "category_done");
  assert.equal(done.date, vnDate(Date.now()));
  assert.equal(done.items[0].sources[0].url, "https://vnexpress.net/1");
  const end = calls.find((c) => c.op === "run_done");
  assert.equal(end.markDone, true);
});

test("startNews keeps old news and retries later when Claude fails", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-"));
  const calls = [];
  const post = async (b) => {
    calls.push(b.op);
    if (b.op === "sync") return { config: { time: "00:00", perCategory: 3, maxAgeHours: 30 }, lastRunDate: "", runRequested: true, running: false, categories: [{ id: "c1", name: "X", feeds: [{ id: "f1", publisher: "P", url: "https://f1", lang: "vi" }] }] };
    return { ok: true };
  };
  const rss = `<rss><channel><item><title>T</title><link>https://p.vn/1</link><pubDate>${new Date(Date.now() - 1000).toUTCString()}</pubDate></item></channel></rss>`;
  const n = startNews({ post, claude: async () => ({ ok: false, limited: true, text: "limit" }), workDir: dir, fetchText: async () => rss, log: () => {}, intervalMs: 3_600_000 });
  await n.tick();
  n.stop();
  assert.ok(!calls.includes("category_done"), "không được ghi đè tin cũ khi lỗi");
  assert.ok(calls.includes("run_done"));
});

test("startNews does not run on its own when auto-update is off, but still runs when requested by hand", async () => {
  const run = async (runRequested) => {
    const calls = [];
    const post = async (b) => {
      calls.push(b.op);
      if (b.op === "sync") return { config: { enabled: false, time: "00:00", perCategory: 3, maxAgeHours: 30 }, lastRunDate: "", runRequested, running: false, categories: [{ id: "c1", name: "X", feeds: [{ id: "f1", publisher: "P", url: "https://f1", lang: "vi" }] }] };
      return { ok: true };
    };
    const n = startNews({ post, claude: async () => ({ ok: false, text: "x" }), workDir: fs.mkdtempSync(path.join(os.tmpdir(), "news-")), fetchText: async () => "<rss/>", log: () => {}, intervalMs: 3_600_000 });
    await n.tick();
    n.stop();
    return calls;
  };
  assert.ok(!(await run(false)).includes("run_start"), "tắt thì không tự chạy");
  assert.ok((await run(true)).includes("run_start"), "bấm tay vẫn chạy");
});
