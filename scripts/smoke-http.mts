import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, max: 3 }) });
const BASE = process.env.BASE ?? "http://localhost:3000";
const results: [string, boolean, string][] = [];
const check = (name: string, ok: boolean, detail = "") => results.push([name, ok, detail]);

async function cookieFor(email: string) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("base64url");
  await db.session.create({ data: { tokenHash: createHash("sha256").update(token).digest("hex"), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) } });
  return `hub_session=${token}`;
}
const get = (path: string, cookie?: string) => fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
const loc = (r: Response) => r.headers.get("location") ?? "";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082", "hex");
const upload = (cookie: string | undefined, bytes: Buffer, name: string, mime: string) => {
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array(bytes)], name, { type: mime }));
  return fetch(BASE + "/api/admin/media", { method: "POST", body: fd, headers: cookie ? { cookie } : {} });
};

const [admin, editor, reviewer] = await Promise.all([cookieFor("admin@example.com"), cookieFor("editor@example.com"), cookieFor("reviewer@example.com")]);

let r = await get("/docs/manage");
check("anon /docs/manage → redirect /login", r.status >= 300 && r.status < 400 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
r = await get("/docs/manage", "hub_session=forged-token");
check("forged cookie /docs/manage → redirect /login (page guard, not just proxy)", r.status >= 300 && r.status < 400 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);

for (const [role, cookie] of [["admin", admin], ["editor", editor], ["reviewer", reviewer]] as const) {
  r = await get("/docs/manage", cookie);
  check(`${role} /docs/manage → 200`, r.status === 200, String(r.status));
}
r = await get("/admin/users", editor);
check("editor /admin/users (Hub admin) → denied", r.status >= 300 && loc(r).includes("denied=admin"), `${r.status} ${loc(r)}`);
r = await get("/admin/audit", editor);
check("editor /admin/audit (Hub admin) → denied", loc(r).includes("denied=admin"), `${r.status} ${loc(r)}`);
r = await get("/admin/users", reviewer);
check("reviewer /admin/users (Hub admin) → denied", loc(r).includes("denied=admin"), `${r.status} ${loc(r)}`);
r = await get("/docs/manage/documents/new", reviewer);
check("reviewer /docs/manage/documents/new → denied", loc(r).includes("denied=1"), `${r.status} ${loc(r)}`);
r = await get("/docs/manage/api/endpoints/new", reviewer);
check("reviewer /docs/manage/api/endpoints/new → denied", loc(r).includes("denied=1"), `${r.status} ${loc(r)}`);
r = await get("/admin/users", admin);
check("super admin /admin/users → 200", r.status === 200, String(r.status));
r = await get("/admin/audit", admin);
check("super admin /admin/audit → 200", r.status === 200, String(r.status));
r = await get("/docs/manage/documents/new", editor);
check("editor /docs/manage/documents/new → 200", r.status === 200, String(r.status));

// Tool chạy trên trình duyệt: trang vẫn phải đăng nhập + có quyền tool (reviewer chỉ có quyền Tài liệu API)
for (const tool of ["image-studio", "project-analyzer", "pdf-to-word", "doc-compare", "speed-typing", "listen-fill", "word-quest", "ai-image-studio"]) {
  r = await get(`/${tool}`);
  check(`anon /${tool} → redirect /login`, r.status >= 300 && r.status < 400 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
  r = await get(`/${tool}`, "hub_session=forged-token");
  check(`forged cookie /${tool} → redirect /login`, r.status >= 300 && r.status < 400 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
  r = await get(`/${tool}`, reviewer);
  check(`reviewer /${tool} (no tool access) → denied`, r.status >= 300 && loc(r).includes(`denied=${tool}`), `${r.status} ${loc(r)}`);
  r = await get(`/${tool}`, admin);
  check(`super admin /${tool} → 200`, r.status === 200, String(r.status));
}
r = await get("/listen-fill/studio", reviewer);
check("reviewer /listen-fill/studio (no tool access) → denied", r.status >= 300 && loc(r).includes("denied=listen-fill"), `${r.status} ${loc(r)}`);
r = await get("/listen-fill/studio", admin);
check("super admin /listen-fill/studio → 200", r.status === 200, String(r.status));
const player = await db.user.create({ data: { email: `player-${Date.now()}@test.local`, name: "P", passwordHash: "x", toolAccess: { create: { tool: "listen-fill", role: "PLAYER" } } } });
const playerCookie = await cookieFor(player.email);
r = await get("/listen-fill", playerCookie);
check("listen-fill player → 200", r.status === 200, String(r.status));
r = await get("/listen-fill/studio", playerCookie);
check("listen-fill player /studio (not editor) → denied", r.status >= 300 && loc(r).includes("denied=studio"), `${r.status} ${loc(r)}`);

// ---------- Nghe & điền từ: xuất bản bài từ Content Studio (database + audio có Range) ----------
const lessonId = `smoke-${Date.now().toString(36)}`;
const smokeLesson = {
  schemaVersion: 1, id: lessonId, title: "Smoke lesson", description: "d", language: "en", locale: "en-US", level: "A2", category: "Food", tags: [], status: "draft",
  transcript: "Can I have a latte, please?", vocabulary: [], audio: { mode: "auto", ttsEnabled: true, ttsRate: 1 },
  questions: [{ id: `${lessonId}-q1`, type: "missing-word", text: "Can I have a latte, please?", sentence: "Can I have a ____, please?", answer: "latte", acceptedAnswers: ["latte"], points: 10 }],
};
const MP3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(2048, 7)]);
const publish = (cookie: string | undefined, extra: Record<string, string> = {}, audio: Buffer | null = MP3) => {
  const fd = new FormData();
  fd.set("lesson", JSON.stringify(smokeLesson));
  if (audio) fd.set("audio", new File([new Uint8Array(audio)], "a.mp3", { type: "audio/mpeg" }));
  return fetch(BASE + "/api/listen-fill/publish", { method: "POST", body: fd, headers: { ...(cookie ? { cookie } : {}), ...extra } });
};
r = await get("/api/listen-fill/lessons");
check("anon GET /api/listen-fill/lessons → 401", r.status === 401, String(r.status));
r = await get("/api/listen-fill/lessons", reviewer);
check("no tool access GET /api/listen-fill/lessons → 403", r.status === 403, String(r.status));
r = await publish(playerCookie);
check("player cannot publish a lesson → 403", r.status === 403, String(r.status));
r = await publish(admin, { origin: "https://evil.example" });
check("publish from another origin → 403", r.status === 403, String(r.status));
r = await publish(admin, {}, Buffer.from("<html>not audio</html>"));
check("publish rejects a file that is not audio → 422", r.status === 422, String(r.status));
r = await publish(admin);
const published = (await r.json().catch(() => ({}))) as { lesson?: { audio?: { src?: string } } };
const audioSrc = published.lesson?.audio?.src ?? "";
check("editor publishes a lesson with MP3 → 200", r.status === 200 && audioSrc.startsWith("/api/listen-fill/audio/"), `${r.status} ${audioSrc}`);
r = await get("/api/listen-fill/lessons", playerCookie);
check("player sees the published lesson in the library", r.status === 200 && ((await r.json()) as { lessons: { id: string }[] }).lessons.some((l) => l.id === lessonId), String(r.status));
r = await fetch(BASE + audioSrc, { headers: { cookie: playerCookie, range: "bytes=0-9" } });
check("audio supports Range (seeking) → 206", r.status === 206 && r.headers.get("content-range") === `bytes 0-9/${MP3.length}` && (await r.arrayBuffer()).byteLength === 10, `${r.status} ${r.headers.get("content-range")}`);
r = await get(audioSrc);
check("anon audio → 401", r.status === 401, String(r.status));
r = await fetch(`${BASE}/api/listen-fill/lessons/${lessonId}`, { method: "DELETE", headers: { cookie: playerCookie } });
check("player cannot unpublish → 403", r.status === 403, String(r.status));
r = await fetch(`${BASE}/api/listen-fill/lessons/${lessonId}`, { method: "DELETE", headers: { cookie: admin } });
check("editor unpublishes the lesson → 200", r.status === 200, String(r.status));
r = await get(`/api/listen-fill/lessons/${lessonId}`, playerCookie);
check("unpublished lesson is gone → 404", r.status === 404, String(r.status));

// ---------- 365 Word Quest: tài nguyên tĩnh (từ điển offline, thumbnail) ----------
r = await get("/games/word-quest/dictionary/words.txt");
const words = await r.text();
const wordList = words.split("\n");
check("word-quest dictionary served as a static file (170k+ words)", r.status === 200 && wordList.length > 150_000 && wordList.includes("quiz"), String(r.status));
r = await get("/games/word-quest/dictionary/definitions/se.json");
const seaEntry = ((await r.json()) as Record<string, { vi?: [string, string[]][] }>).sea;
check("word-quest definitions served (Vietnamese meaning of \"sea\")", r.status === 200 && !!seaEntry?.vi?.[0]?.[1].includes("Biển"), String(r.status));
r = await get("/games/word-quest/dictionary/LICENSE-Wiktionary.txt");
check("Wiktionary CC BY-SA notice shipped with the data", r.status === 200 && (await r.text()).includes("CC BY-SA 4.0"), String(r.status));
r = await get("/games/word-quest/dictionary/LICENSE-WordNet.txt");
check("WordNet license shipped with the data", r.status === 200 && (await r.text()).includes("Princeton"), String(r.status));
r = await get("/games/word-quest/thumbnail.svg");
check("word-quest thumbnail served", r.status === 200 && (r.headers.get("content-type") ?? "").includes("svg"), String(r.status));
r = await get("/");
check("anonymous / is the introduction page with the price list", r.status === 200 && (await r.text()).includes("Bảng giá"), String(r.status));
r = await get("/", admin);
check("signed-in / opens the Today page first", r.status >= 300 && r.status < 400 && loc(r).endsWith("/today"), `${r.status} ${loc(r)}`);
r = await get("/dashboard", admin);
const dash = await r.text();
check("dashboard is still available and lists 365 Word Quest as a module", r.status === 200 && dash.includes("whoami") && dash.includes("365 Word Quest"), String(r.status));

// ---------- PWA: cài được như ứng dụng (tài nguyên công khai, kể cả khi chưa đăng nhập) ----------
r = await get("/manifest.webmanifest");
const pwaManifest = (await r.json().catch(() => ({}))) as { name?: string; icons?: { src: string }[] };
check("PWA manifest served to anonymous users", r.status === 200 && pwaManifest.name === "IT Tool Hub" && (pwaManifest.icons?.length ?? 0) >= 3, String(r.status));
for (const icon of pwaManifest.icons ?? []) {
  r = await get(icon.src);
  check(`PWA icon ${icon.src} served`, r.status === 200, String(r.status));
}
r = await get("/sw.js");
check("service worker served as JS, never cached by the browser", r.status === 200 && (r.headers.get("content-type") ?? "").includes("javascript") && (r.headers.get("cache-control") ?? "").includes("no-store"), `${r.status} ${r.headers.get("content-type")} ${r.headers.get("cache-control")}`);
r = await get("/offline.html");
check("offline fallback page served", r.status === 200 && (await r.text()).includes("offline"), String(r.status));
r = await get("/login");
const loginHtml = await r.text();
check("pages link the manifest, icons and theme colour", loginHtml.includes('rel="manifest"') && loginHtml.includes("apple-touch-icon") && loginHtml.includes("theme-color"), String(r.status));

// ---------- Thumbnail của mọi công cụ (file tĩnh trong public/thumbnails, không qua proxy đăng nhập) ----------
const thumbs = readdirSync("public/thumbnails").filter((f) => f.endsWith(".svg")).map((f) => "/thumbnails/" + f);
check("a thumbnail exists for every tool + admin card", thumbs.length >= 12, String(thumbs.length));
for (const src of thumbs) {
  r = await get(src);
  check(`thumbnail ${src} served as SVG`, r.status === 200 && (r.headers.get("content-type") ?? "").includes("svg"), String(r.status));
}

// ---------- Cài đặt công cụ (chỉ Super Admin) ----------
r = await get("/admin/tool-settings/listen-fill", admin);
const settingsHtml = await r.text();
check("super admin /admin/tool-settings shows the value in use", r.status === 200 && settingsHtml.includes("Đang dùng") && settingsHtml.includes("LISTEN_FILL_MAX_AUDIO_MB") && !settingsHtml.includes("VOICE_API_KEY"), String(r.status));
r = await get("/admin/tool-settings", reviewer);
check("non super admin /admin/tool-settings → denied", r.status >= 300 && r.status < 400, `${r.status} ${loc(r)}`);

// Selling by plan: new admin pages are Super Admin only; public pages answer without a session
for (const page of ["/admin", "/admin/orders", "/admin/plans", "/admin/customers", "/admin/payment", "/admin/tool-settings", "/admin/tool-settings/docs"]) {
  r = await get(page, admin);
  check(`super admin ${page} → 200`, r.status === 200, String(r.status));
  r = await get(page, reviewer);
  check(`non super admin ${page} → denied`, r.status >= 300 && r.status < 400, `${r.status} ${loc(r)}`);
}
for (const page of ["/pricing", "/terms", "/privacy"]) {
  r = await get(page);
  check(`anonymous ${page} → 200`, r.status === 200, String(r.status));
}
r = await get("/register");
check("registration is closed until the admin opens it", r.status >= 300 && loc(r).includes("/pricing"), `${r.status} ${loc(r)}`);
r = await get("/billing");
check("anonymous /billing → login", r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);

// Daily-life pages: public calculators, everything else needs a session
for (const page of ["/tinh", "/tinh/luong", "/tinh/lai-vay", "/tinh/tien-dien", "/tinh/lai-kep", "/tinh/phan-tram", "/tinh/ty-gia", "/tinh/bmi", "/tinh/tuoi", "/tinh/doi-don-vi", "/tinh/gpa", "/tinh/emoji", "/tinh/may-tinh", "/tinh/doc-so", "/tinh/tra-gop", "/tinh/so-gia", "/tinh/tien-xang", "/tinh/vat-lieu", "/tinh/lich-am", "/tinh/dem-gio", "/tinh/calo", "/tinh/du-sinh", "/tinh/chu-ky", "/tinh/giac-ngu", "/tinh/ngay-cong", "/tinh/mui-gio", "/tinh/xo-so", "/tinh/gia-hom-nay", "/tinh/lich-cat-dien", "/tinh/phat-giao-thong", "/tinh/sap-nhap"]) {
  r = await get(page);
  check(`anonymous ${page} → 200`, r.status === 200, String(r.status));
}
for (const page of ["/today", "/tools", "/reminders", "/expense", "/qr-pay", "/split-bill", "/scan-pdf", "/color-picker", "/qr-maker", "/id-photo", "/lucky-wheel"]) {
  r = await get(page);
  check(`anonymous ${page} → login`, r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
  r = await get(page, admin);
  check(`super admin ${page} → 200`, r.status === 200, String(r.status));
}

// Thư mỗi ngày: trang công khai mở được kể cả khi chưa có thư; trang quản trị cần Super Admin
r = await get("/thu");
check("anonymous /thu → 200", r.status === 200, String(r.status));
r = await get("/thu/99999");
check("unknown letter → 404", r.status === 404, String(r.status));
r = await get("/thu/abc");
check("bad letter number → 404", r.status === 404, String(r.status));
r = await get("/admin/letters");
check("anonymous /admin/letters → login", r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
r = await get("/admin/letters", admin);
check("super admin /admin/letters → 200", r.status === 200, String(r.status));

// ---------- 365 Translate Studio: camera cho phép trên chính site (chụp ảnh để dịch) ----------
r = await get("/translate-studio", admin);
check("super admin /translate-studio → 200", r.status === 200, String(r.status));
check("Permissions-Policy allows camera + microphone for this site only", (r.headers.get("permissions-policy") ?? "").includes("camera=(self)") && (r.headers.get("permissions-policy") ?? "").includes("microphone=(self)"), r.headers.get("permissions-policy") ?? "");
r = await get("/translate-studio", reviewer);
check("reviewer /translate-studio (no tool access) → denied", r.status >= 300 && loc(r).includes("denied=translate-studio"), `${r.status} ${loc(r)}`);
await db.user.delete({ where: { id: player.id } });
r = await get("/listen-fill/play/hotel-001", admin);
check("listen-fill lesson page renders", r.status === 200, String(r.status));
r = await get("/listen-fill-data/manifest.json");
check("listen-fill manifest served as static JSON", r.status === 200 && (r.headers.get("content-type") ?? "").includes("json"), `${r.status} ${r.headers.get("content-type")}`);
const analyze = (cookie?: string, origin?: string) => {
  const fd = new FormData();
  fd.set("repoUrl", "https://github.com/vercel/next.js");
  return fetch(BASE + "/api/project-analyzer/analyze", { method: "POST", body: fd, headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) } });
};
r = await analyze();
check("project-analyzer API anon → 401", r.status === 401, String(r.status));
r = await analyze(reviewer);
check("project-analyzer API without tool access → 403", r.status === 403, String(r.status));
r = await analyze(admin, "https://evil.example");
check("project-analyzer API foreign Origin (CSRF) → 403", r.status === 403, String(r.status));

// deactivated user loses access immediately
const victim = await db.user.create({ data: { email: `victim-${Date.now()}@test.local`, name: "V", passwordHash: "x", toolAccess: { create: { tool: "docs", role: "EDITOR" } } } });
const vtoken = randomBytes(32).toString("base64url");
await db.session.create({ data: { tokenHash: createHash("sha256").update(vtoken).digest("hex"), userId: victim.id, expiresAt: new Date(Date.now() + 3600_000) } });
r = await get("/docs/manage", `hub_session=${vtoken}`);
check("active user /docs/manage → 200", r.status === 200, String(r.status));
await db.user.update({ where: { id: victim.id }, data: { active: false } });
r = await get("/docs/manage", `hub_session=${vtoken}`);
check("deactivated user /docs/manage → redirect /login", r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
await db.user.delete({ where: { id: victim.id } });
await db.session.updateMany({ where: { expiresAt: { gt: new Date() }, user: { email: { in: [] } } }, data: {} });

// expired session
const exp = randomBytes(32).toString("base64url");
const adminUser = await db.user.findUniqueOrThrow({ where: { email: "admin@example.com" } });
await db.session.create({ data: { tokenHash: createHash("sha256").update(exp).digest("hex"), userId: adminUser.id, expiresAt: new Date(Date.now() - 1000) } });
r = await get("/docs/manage", `hub_session=${exp}`);
check("expired session → redirect /login", r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);

// media upload
r = await upload(undefined, PNG, "a.png", "image/png");
check("media upload anon → 401", r.status === 401, String(r.status));
r = await upload(reviewer, PNG, "a.png", "image/png");
check("media upload reviewer → 403", r.status === 403, String(r.status));
r = await upload(editor, Buffer.from("<script>alert(1)</script>"), "x.png", "image/png");
check("media: html disguised as image/png → 422", r.status === 422, String(r.status));
r = await upload(editor, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), "x.svg", "image/svg+xml");
check("media: svg → 422", r.status === 422, String(r.status));
r = await upload(editor, Buffer.alloc(2 * 1024 * 1024 + 10, 1), "big.png", "image/png");
check("media: > 2MB → 422", r.status === 422, String(r.status));
r = await upload(editor, PNG, "ok.png", "image/png");
const okBody = (await r.json()) as { id?: string; url?: string };
check("media upload editor PNG → 201", r.status === 201 && !!okBody.url, String(r.status));
if (okBody.url) {
  const m = await get(okBody.url);
  check("media serve: image/png + nosniff + sandbox CSP", m.status === 200 && m.headers.get("content-type") === "image/png" && m.headers.get("x-content-type-options") === "nosniff" && (m.headers.get("content-security-policy") ?? "").includes("sandbox"), `${m.status} ${m.headers.get("content-type")}`);
  await db.media.delete({ where: { id: okBody.id! } });
}
const csrf = new FormData();
csrf.set("file", new File([new Uint8Array(PNG)], "c.png", { type: "image/png" }));
r = await fetch(BASE + "/api/admin/media", { method: "POST", body: csrf, headers: { cookie: editor, origin: "https://evil.example" } });
check("media upload with foreign Origin (CSRF) → 403", r.status === 403, String(r.status));

// feedback + try-it CSRF / visibility
const pub = await db.document.findFirstOrThrow({ where: { status: "PUBLISHED" } });
const draft = await db.document.findFirstOrThrow({ where: { status: "DRAFT" } });
const fb = (documentId: string, headers: Record<string, string> = {}) => fetch(BASE + "/api/feedback", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ documentId, helpful: true, comment: "<script>x</script>" }) });
r = await fb(pub.id, { origin: "https://evil.example" });
check("feedback foreign Origin → 403", r.status === 403, String(r.status));
r = await fb(draft.id);
check("feedback on draft doc → 404", r.status === 404, String(r.status));
r = await fb(pub.id);
check("feedback on published doc → 201", r.status === 201, String(r.status));
await db.feedback.deleteMany({ where: { comment: "<script>x</script>" } });
r = await fetch(BASE + "/api/try-it", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: "{}" });
check("try-it foreign Origin → 403", r.status === 403, String(r.status));
r = await fetch(BASE + "/api/try-it", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ server: "http://169.254.169.254", method: "GET", path: "/latest/meta-data" }) });
check("try-it untrusted metadata server → 403", r.status === 403, String(r.status));

// search visibility over HTTP
const sAnon = (await (await get("/api/search?q=sắp ra mắt")).json()) as { docs: unknown[] };
const sStaff = (await (await get("/api/search?q=sắp ra mắt", editor)).json()) as { docs: unknown[] };
check("search: draft hidden for anon", sAnon.docs.length === 0, String(sAnon.docs.length));
check("search: draft visible for staff", sStaff.docs.length === 1, String(sStaff.docs.length));
const arch = (await (await get("/api/search?q=SDK cũ", editor)).json()) as { docs: unknown[] };
check("search: archived hidden even for staff", arch.docs.length === 0, String(arch.docs.length));

// public visibility + headers
r = await get("/docs/docs/upcoming-features");
check("public draft page → 404", r.status === 404, String(r.status));
r = await get("/docs/docs/legacy-sdk");
check("public archived page → 404", r.status === 404, String(r.status));
r = await get("/docs/docs/quickstart");
const h = r.headers;
check("security headers", h.get("x-content-type-options") === "nosniff" && h.get("x-frame-options") === "DENY" && !h.get("x-powered-by"), `${h.get("x-frame-options")}`);
const html = await r.text();
check("canonical + meta description present", /rel="canonical" href="http:\/\/localhost:3000\/docs\/docs\/quickstart"/.test(html) && /<meta name="description"/.test(html), "");
check("page does not leak DATABASE_URL / secrets", !/postgres(ql)?:\/\/|mysql:\/\/|scrypt\$/.test(html), "");


// ---------- per-project access: the internal "payments" project ----------
const privDoc = await db.document.findFirstOrThrow({ where: { space: { slug: "payments" } } });
r = await get("/docs/payments");
check("private project, anonymous -> redirect to /login?next=", r.status >= 300 && r.status < 400 && loc(r).includes("/login") && loc(r).includes("next="), `${r.status} ${loc(r)}`);
r = await get("/docs/payments/overview");
check("private doc, anonymous -> redirect to login", r.status >= 300 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
r = await get("/docs/payments", reviewer);
check("private project, non-member reviewer -> 404", r.status === 404, String(r.status));
r = await get("/docs/payments/overview", reviewer);
check("private doc, non-member reviewer -> 404", r.status === 404, String(r.status));
r = await get("/docs/payments/overview", editor);
check("private doc, member editor -> 200", r.status === 200, String(r.status));
r = await get("/docs/payments/api/v1/charges", editor);
check("private API reference, member -> 200", r.status === 200, String(r.status));
r = await get("/docs/payments/overview", admin);
check("private doc, global admin -> 200", r.status === 200, String(r.status));
r = await get("/api/v1/spaces/payments/openapi");
check("private OpenAPI export, anonymous -> 404", r.status === 404, String(r.status));
r = await get("/api/v1/spaces/payments/openapi", editor);
check("private OpenAPI export, member -> 200", r.status === 200, String(r.status));
r = await get("/api/v1/spaces/payments/openapi", reviewer);
check("private OpenAPI export, non-member -> 404", r.status === 404, String(r.status));
const sPay = (await (await get("/api/search?q=Payments")).json()) as { docs: unknown[]; endpoints: unknown[] };
check("search: private project hidden from anonymous", sPay.docs.length === 0, String(sPay.docs.length));
const sPayRev = (await (await get("/api/search?q=Payments", reviewer)).json()) as { docs: unknown[] };
check("search: private project hidden from non-member", sPayRev.docs.length === 0, String(sPayRev.docs.length));
const sPayEd = (await (await get("/api/search?q=Payments", editor)).json()) as { docs: unknown[] };
check("search: private project visible to member", sPayEd.docs.length >= 1, String(sPayEd.docs.length));
const sEp = (await (await get("/api/search?q=POST%20/charges")).json()) as { endpoints: unknown[] };
check("search: private endpoint hidden from anonymous", sEp.endpoints.length === 0, String(sEp.endpoints.length));
r = await fb(privDoc.id);
check("feedback on private doc, anonymous -> 404", r.status === 404, String(r.status));
r = await get("/docs/manage/documents/" + privDoc.id, reviewer);
check("admin editor page of private doc, non-member -> 404", r.status === 404, String(r.status));
r = await get("/docs/manage/documents/" + privDoc.id, editor);
check("admin editor page of private doc, member -> 200", r.status === 200, String(r.status));

const home = await (await get("/docs")).text();
check("docs home /docs (anonymous): lists public project, hides internal one", home.includes("Acme API") && !home.includes("Payments API"), "");
const homeEd = await (await get("/docs", editor)).text();
check("docs home /docs (member): lists internal project too", homeEd.includes("Acme API") && homeEd.includes("Payments API"), "");

// ---------- review workflow visibility ----------
const inReview = await db.document.findFirstOrThrow({ where: { slug: "rate-limits", status: "IN_REVIEW" } });
r = await get("/docs/docs/rate-limits");
check("in-review doc, anonymous -> 404", r.status === 404, String(r.status));
r = await get("/docs/docs/rate-limits", reviewer);
const revHtml = await r.text();
check("in-review doc, member reviewer -> 200 with review banner", r.status === 200 && revHtml.includes("Đang chờ duyệt"), String(r.status));
check("unpublished page is noindex", /<meta name="robots" content="noindex/.test(revHtml), "");
r = await get("/docs/manage/documents/" + inReview.id, reviewer);
const edHtml = await r.text();
check("reviewer sees review panel with approve / request changes", r.status === 200 && edHtml.includes("Review") && !edHtml.includes(">Lưu<"), String(r.status));
r = await get("/docs/manage/reviews", reviewer);
const qHtml = await r.text();
check("review queue lists the in-review doc for the reviewer", r.status === 200 && qHtml.includes("Giới hạn tốc độ"), String(r.status));
r = await get("/docs/manage/reviews", editor);
check("review queue page opens for editor", r.status === 200, String(r.status));
r = await get("/sitemap.xml");
const sm = await r.text();
check("sitemap excludes private + unpublished", !sm.includes("/payments") && !sm.includes("rate-limits"), "");
r = await get("/docs/docs/quickstart");
check("public published doc stays open to anonymous", r.status === 200, String(r.status));

// ---------- import guide page + sample downloads ----------
r = await get("/docs/manage/import-guide");
check("import guide, anonymous -> redirect to /login", r.status >= 300 && r.status < 400 && loc(r).includes("/login"), `${r.status} ${loc(r)}`);
r = await get("/docs/manage/import-guide", editor);
const guideHtml = await r.text();
check("import guide page opens for staff", r.status === 200, String(r.status));
check("guide lists all sample formats", ["OpenAPI 3 · YAML", "OpenAPI 3 · JSON", "Swagger 2.0 · YAML", "Ví dụ thật"].every((t) => guideHtml.includes(t)), "");
check("guide shows sample content with syntax highlighting", guideHtml.includes("openapi") && guideHtml.includes("shiki"), "");
check("guide renders the written instructions", guideHtml.includes("Quy trình 5 bước") && guideHtml.includes("Các dạng file được hỗ trợ"), "");
r = await get("/docs/manage/import-guide", reviewer);
check("import guide opens for reviewers too", r.status === 200, String(r.status));
r = await get("/api/admin/templates/MAU-FILE-API.openapi.yaml");
check("sample download, anonymous -> 401", r.status === 401, String(r.status));
for (const f of ["MAU-FILE-API.openapi.yaml", "MAU-FILE-API.openapi.json", "MAU-FILE-API.swagger2.yaml", "365home-user.openapi.yaml"]) {
  r = await get("/api/admin/templates/" + f, editor);
  const body = await r.text();
  check(`sample download ${f} -> 200 attachment`, r.status === 200 && (r.headers.get("content-disposition") ?? "").includes(f) && body.length > 500, `${r.status}`);
}
for (const bad of ["..%2F..%2F.env", "..%5C..%5C.env", "package.json", "HUONG-DAN-VIET-FILE-API.md", "%2e%2e%2fprisma%2fschema.prisma"]) {
  r = await get("/api/admin/templates/" + bad, editor);
  check(`sample download rejects ${bad} -> 404`, r.status === 404, String(r.status));
}

// ---------- the import form shows a visible upload box ----------
r = await get("/docs/manage/api", editor);
const apiHtml = await r.text();
check("API admin page shows the upload drop area", r.status === 200 && apiHtml.includes("Kéo thả nhiều file vào đây") && apiHtml.includes('type="file"') && apiHtml.includes("multiple") && apiHtml.includes("border-dashed"), String(r.status));
check("import form offers the three import modes", ["Thêm mới và cập nhật endpoint trùng", "Chỉ thêm endpoint mới", "Thay thế toàn bộ phiên bản"].every((t) => apiHtml.includes(t)), "");

// ---------- health check ----------
r = await get("/api/health");
const healthBody = (await r.json()) as { status?: string };
check("/api/health reports ok when configured", r.status === 200 && healthBody.status === "ok" && r.headers.get("cache-control") === "no-store", `${r.status} ${JSON.stringify(healthBody)}`);

// cleanup the sessions I created
await db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { ip: null, userAgent: null }] } });
await db.$disconnect();

let failed = 0;
for (const [n, ok, d] of results) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  [" + d + "]"}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
