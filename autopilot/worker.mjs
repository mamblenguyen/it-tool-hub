// Worker: chạy trên máy/VPS đã đăng nhập Claude. Chỉ gọi RA hub (Vercel), không mở cổng nào.
//   HUB_URL=https://<domain-hub> HUB_WORKER_TOKEN=<token> node worker.mjs
// Hub giữ danh sách việc; worker hỏi hub mỗi 5 giây, nhận việc đã xác nhận, làm xong báo kết quả lại.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyUpdate } from "./updater.mjs";
import { get, update, now, LOGS, REPOS } from "./store.mjs";
import { hooks, executeTask, scanProject, detectProject, running, localDay, probeClaude, ghLogin, githubEnvFor } from "./runner.mjs";

const HUB = (process.env.HUB_URL || "").replace(/\/+$/, "");
const TOKEN = process.env.HUB_WORKER_TOKEN || "";
const VERSION = "1";
if (!/^https?:\/\//.test(HUB) || TOKEN.length < 24) {
  console.error("Thiếu cấu hình. Đặt HUB_URL (vd. https://hub.example.com) và HUB_WORKER_TOKEN (>= 24 ký tự, trùng AUTOPILOT_WORKER_TOKEN trên hub).");
  process.exit(1);
}

// Worker chỉ làm việc trong các thư mục này (mặc định: thư mục home của tài khoản chạy worker)
const real = (p) => {
  try {
    return fs.realpathSync.native(p); // .native: đổi cả tên ngắn 8.3 của Windows (ADMINI~1) về tên thật
  } catch {
    return path.resolve(p);
  }
};
const ROOTS = [...(process.env.AUTOPILOT_ROOTS || os.homedir()).split(",").map((s) => s.trim()).filter(Boolean), REPOS].map(real);
const inRoots = (p) => ROOTS.some((r) => {
  const rel = path.relative(r, real(p));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastError = "";

/**
 * Mọi thứ worker gửi lên hub (log, kết quả, báo cáo, diff) đi qua đây, nên che token ở đúng một chỗ: các token đã xin từ hub
 * và mọi chuỗi trông như token Claude/GitHub. Phòng khi Claude hoặc một lệnh trong repo in token ra.
 */
const TOKEN_PATTERNS = [/sk-ant-[A-Za-z0-9_-]{16,}/g, /(?:github_pat_|ghp_|gho_|ghu_|ghs_)[A-Za-z0-9_]{16,}/g];
const MASK = "[token đã ẩn]";
function redact(s) {
  let out = s;
  for (const c of credCache.values()) if (c.token && c.token.length >= 8) out = out.split(c.token).join(MASK);
  for (const re of TOKEN_PATTERNS) out = out.replace(re, MASK);
  return out;
}
function redactDeep(v) {
  if (typeof v === "string") return redact(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x)]));
  return v;
}

async function hub(body, tries = 1) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`${HUB}/api/autopilot/worker`, {
        method: "POST",
        headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify(redactDeep(body)),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 401) throw new Error("hub từ chối token (AUTOPILOT_WORKER_TOKEN chưa đặt hoặc không khớp)");
      if (!res.ok) throw new Error(`hub trả lỗi ${res.status}`);
      lastError = "";
      return await res.json();
    } catch (e) {
      err = e;
      if (i < tries - 1) await sleep(2000 * (i + 1));
    }
  }
  throw err;
}
function reportError(e) {
  const msg = String(e?.message || e);
  if (msg !== lastError) console.error(`[worker] ${new Date().toLocaleTimeString("vi-VN")} ${msg}`);
  lastError = msg;
}

/* ---------- đẩy kết quả về hub ---------- */
const logBuf = new Map(); // taskId -> text chưa gửi
const chain = new Map(); // taskId -> promise (giữ đúng thứ tự cập nhật)
let localPause = 0;

function enqueue(id, job) {
  const next = (chain.get(id) || Promise.resolve()).then(job).catch(reportError);
  chain.set(id, next);
  return next;
}
const takeLog = (id) => {
  const t = logBuf.get(id) || "";
  logBuf.delete(id);
  return t;
};

hooks.log = (id, line) => {
  if (id.startsWith("scan-")) return; // log quét chỉ giữ ở máy worker
  logBuf.set(id, (logBuf.get(id) || "") + line);
};
hooks.pause = (until) => {
  localPause = Math.max(localPause, until);
};
hooks.scanDone = async (payload) => {
  try {
    await hub({ op: "scan_done", ...payload }, 3);
  } catch (e) {
    // không báo được kết quả về hub: tạm nghỉ quét dự án này để khỏi lặp lại và tốn hạn mức
    scanCooldown.set(payload.projectId, now());
    reportError(e);
  }
};
hooks.task = (t, patch) => {
  const p = {};
  for (const k of ["status", "result", "stat", "prUrl", "pushNote", "branch", "attempts"]) if (k in patch) p[k] = patch[k];
  if (p.status === "running") delete p.status; // hub đã đặt "running" lúc nhận việc
  enqueue(t.id, async () => {
    const log = takeLog(t.id).slice(-50_000);
    const body = { op: "task_update", taskId: t.id, patch: p };
    if (log) body.log = log;
    if (p.status === "review") {
      try {
        body.diff = fs.readFileSync(path.join(LOGS, `${t.id}.diff`), "utf8").slice(0, 400_000);
      } catch {}
    }
    if (!log && Object.keys(p).length === 0) return;
    try {
      await hub(body, 3);
    } catch (e) {
      if (log) logBuf.set(t.id, log + (logBuf.get(t.id) || "")); // gửi lại lần sau
      throw e;
    }
  });
};
setInterval(() => {
  for (const id of [...logBuf.keys()]) {
    enqueue(id, async () => {
      const log = takeLog(id).slice(-50_000);
      if (!log) return;
      try {
        await hub({ op: "task_update", taskId: id, log });
      } catch (e) {
        logBuf.set(id, log + (logBuf.get(id) || ""));
        throw e;
      }
    });
  }
}, 3000);

/* ---------- tài khoản Claude / GitHub ---------- */
// Danh sách (không có token) đến từ hub mỗi lần đồng bộ. Token chỉ được xin khi cần dùng và giữ trong bộ nhớ, không ghi ra đĩa.
let accounts = [];
const local = { limitedUntil: 0, invalidUntil: 0 }; // đăng nhập Claude sẵn có trên máy worker (tài khoản mặc định, dùng đầu tiên)
const credCache = new Map(); // accountId -> { token, exp }
const verifying = new Set();
const usable = (a) => a.enabled && a.status !== "invalid" && a.status !== "pending" && !(a.limitedUntil > now());

async function getToken(id) {
  const c = credCache.get(id);
  if (c && c.exp > now()) return c.token;
  const r = await hub({ op: "credential", accountId: id }, 2);
  credCache.set(id, { token: r.token, exp: now() + 10 * 60_000 });
  return r.token;
}

/** Tài khoản Claude dùng được kế tiếp (đăng nhập sẵn trên máy trước, rồi các tài khoản đã thêm theo thứ tự ưu tiên) */
hooks.claudeAccount = async (tried) => {
  if (!tried.has("local") && now() >= local.limitedUntil && now() >= local.invalidUntil) {
    return { id: "local", label: "Đăng nhập sẵn trên máy worker", token: null };
  }
  for (const a of accounts) {
    if (a.kind !== "claude" || tried.has(a.id) || !usable(a)) continue;
    try {
      return { id: a.id, label: a.label, token: await getToken(a.id) };
    } catch (e) {
      tried.add(a.id);
      reportError(e);
    }
  }
  return null;
};

hooks.claudeReport = (id, status, message) => {
  const until = now() + 30 * 60_000;
  if (id === "local") {
    if (status === "limited") local.limitedUntil = until;
    else if (status === "invalid") local.invalidUntil = now() + 10 * 60_000;
    else {
      local.limitedUntil = 0;
      local.invalidUntil = 0;
    }
    return;
  }
  const a = accounts.find((x) => x.id === id);
  if (a) {
    a.status = status; // dùng ngay cho lần chọn kế tiếp, không đợi đồng bộ
    a.limitedUntil = status === "limited" ? until : 0;
  }
  if (status === "invalid") credCache.delete(id);
  hub({ op: "account_report", accountId: id, status, until: status === "limited" ? until : undefined, message: message?.slice(0, 400) }).catch(reportError);
};

hooks.githubEnv = async (p) => {
  if (!p.githubAccountId) return {}; // dùng đăng nhập GitHub sẵn có trên máy worker
  try {
    return githubEnvFor(await getToken(p.githubAccountId));
  } catch (e) {
    throw new Error(`Không lấy được token GitHub của dự án (tài khoản bị tắt/xóa hoặc không giải mã được): ${e.message}`);
  }
};

/** Tài khoản mới thêm: thử token thật rồi báo kết quả để hub hiện "dùng được" hoặc lý do lỗi */
async function verifyAccount(a) {
  if (verifying.has(a.id)) return;
  verifying.add(a.id);
  try {
    const token = await getToken(a.id);
    if (a.kind === "github") {
      const r = await ghLogin(githubEnvFor(token));
      const login = r.out.trim();
      if (r.code === 0 && login) await hub({ op: "account_report", accountId: a.id, status: "ok", login }, 2);
      else await hub({ op: "account_report", accountId: a.id, status: "invalid", message: `GitHub từ chối token: ${r.out.trim().slice(-200)}` }, 2);
    } else {
      const r = await probeClaude(token);
      if (r.ok) await hub({ op: "account_report", accountId: a.id, status: "ok" }, 2);
      else if (r.limited) await hub({ op: "account_report", accountId: a.id, status: "limited", until: now() + 30 * 60_000, message: r.text.slice(0, 300) }, 2);
      else await hub({ op: "account_report", accountId: a.id, status: "invalid", message: (r.text || "Token Claude không dùng được").slice(0, 300) }, 2);
    }
  } catch (e) {
    await hub({ op: "account_report", accountId: a.id, status: "invalid", message: String(e?.message || e).slice(0, 300) }).catch(reportError);
  } finally {
    verifying.delete(a.id);
  }
}

/* ---------- vòng lặp chính ---------- */
const activeTasks = new Set();
const scanning = new Set();
const busy = new Set(); // dự án đang có việc → mỗi dự án 1 việc một lúc
const checking = new Set();
const scanQueue = [];
const scanCooldown = new Map(); // dự án -> lúc báo kết quả quét về hub bị lỗi; nghỉ 30 phút rồi mới quét lại
let active = 0;
let pending = [];
const PRIORITY = { high: 0, medium: 1, low: 2 };

function start(projectId, job, onDone) {
  active++;
  busy.add(projectId);
  Promise.resolve()
    .then(job)
    .catch((e) => console.error("[worker] job lỗi:", e))
    .finally(() => {
      active--;
      busy.delete(projectId);
      onDone?.();
    });
}

async function checkProject(p) {
  if (checking.has(p.id)) return;
  checking.add(p.id);
  try {
    const source = p.source.trim();
    const isUrl = /^(https?:\/\/|git@|ssh:\/\/)/i.test(source);
    if (!isUrl && !inRoots(source)) throw new Error(`Đường dẫn nằm ngoài thư mục được phép (${ROOTS.join(", ")})`);
    const d = await detectProject({ source, name: p.name, env: await hooks.githubEnv?.(p) });
    if (!inRoots(d.path)) throw new Error("Repo nằm ngoài thư mục được phép");
    await hub({ op: "project_ready", projectId: p.id, ok: true, patch: { path: d.path, baseBranch: d.baseBranch, checks: d.checks, setup: d.setup, links: d.links, push: d.push } }, 3);
  } catch (e) {
    await hub({ op: "project_ready", projectId: p.id, ok: false, error: String(e?.message || e).slice(0, 900) }, 3).catch(reportError);
  } finally {
    checking.delete(p.id);
  }
}

let pumping = false;
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    const s = get();
    if (now() < s.config.pausedUntil) return;

    // lịch quét: tự động mỗi ngày + khi người dùng bấm "Quét ngay"
    const [hh, mm] = s.config.scanTime.split(":").map(Number);
    const d = new Date();
    const due = d.getHours() * 60 + d.getMinutes() >= hh * 60 + mm;
    for (const p of s.projects) {
      const wanted = p.scanRequested || (due && p.autoScan && p.lastScanDate !== localDay());
      const cooled = now() - (scanCooldown.get(p.id) ?? 0) > 30 * 60_000;
      if (wanted && cooled && !scanning.has(p.id) && !scanQueue.includes(p.id)) scanQueue.push(p.id);
    }

    while (active < s.config.maxParallel) {
      const sid = scanQueue.find((id) => !busy.has(id));
      if (sid) {
        scanQueue.splice(scanQueue.indexOf(sid), 1);
        scanning.add(sid);
        start(sid, () => scanProject(sid), () => scanning.delete(sid));
        continue;
      }
      const candidates = s.tasks
        .filter((t) => t.status === "approved" && !busy.has(t.projectId) && !activeTasks.has(t.id) && s.projects.some((p) => p.id === t.projectId))
        .sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || (a.approvedAt ?? 0) - (b.approvedAt ?? 0));
      let started = false;
      for (const t of candidates) {
        if (busy.has(t.projectId)) continue;
        const r = await hub({ op: "claim", taskId: t.id }, 2);
        if (!r.ok) continue; // người dùng vừa từ chối, hoặc worker khác đã nhận
        activeTasks.add(t.id);
        start(t.projectId, () => executeTask(t), () => activeTasks.delete(t.id));
        started = true;
        break;
      }
      if (!started) break;
    }
  } finally {
    pumping = false;
  }
}

// Nhịp hỏi hub: 5 giây khi có việc đang chạy / chờ chạy / dự án đang kiểm tra; rảnh thì thưa ra (mặc định 30 giây).
// Mỗi lần hỏi là cả loạt truy vấn database nên hỏi dày lúc rảnh vừa tốn lưu lượng vừa không cho database (Neon) ngủ.
const BUSY_POLL_MS = 5000;
const IDLE_POLL_MS = Math.max(BUSY_POLL_MS, Number(process.env.AUTOPILOT_IDLE_POLL_MS) || 30_000);
const ERROR_POLL_MS = 15_000;
let nextPollMs = BUSY_POLL_MS;

let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const res = await hub({ op: "sync", version: VERSION, running: [...activeTasks] });
    const okTime = /^\d{2}:\d{2}$/.test(res.config.scanTime) ? res.config.scanTime : "08:00";
    pending = res.projects.filter((p) => p.state === "PENDING");
    update((s) => {
      s.projects = res.projects.filter((p) => p.state === "READY").map((p) => ({ ...p, maxParallel: 1 }));
      s.tasks = res.tasks.map((t) => ({ ...t, source: "user", updatedAt: now() }));
      s.history = res.history ?? [];
      s.config.scanTime = okTime;
      s.config.maxParallel = Math.min(Math.max(Number(res.config.maxParallel) || 1, 1), 5);
      s.config.pausedUntil = Math.max(res.config.pausedUntil || 0, localPause);
    });
    for (const id of res.cancel) {
      if (activeTasks.has(id)) {
        console.log(`[worker] dừng việc ${id} (đã bị từ chối trên hub)`);
        running.get(id)?.kill();
      }
    }
    accounts = res.accounts ?? [];
    for (const p of pending) void checkProject(p);
    for (const a of accounts) if (a.enabled && a.status === "pending") void verifyAccount(a);
    await pump();
    const busyNow = activeTasks.size > 0 || scanning.size > 0 || pending.length > 0 || res.tasks.some((t) => t.status === "approved" || t.status === "running") || accounts.some((a) => a.enabled && a.status === "pending");
    nextPollMs = busyNow ? BUSY_POLL_MS : IDLE_POLL_MS;
  } catch (e) {
    nextPollMs = ERROR_POLL_MS; // hub/database không với tới được: đừng dồn dập
    reportError(e);
  } finally {
    ticking = false;
  }
}

// Tự cập nhật từ GitHub: chỉ khi không có việc nào đang chạy; thay file xong thì thoát để systemd chạy lại bằng mã mới.
// Tắt bằng AUTOPILOT_AUTOUPDATE=off. Đổi repo/nhánh bằng AUTOPILOT_UPDATE_REPO / AUTOPILOT_UPDATE_BRANCH.
const UPDATE_REPO = process.env.AUTOPILOT_UPDATE_REPO || "mamblenguyen/it-tool-hub";
const UPDATE_BRANCH = process.env.AUTOPILOT_UPDATE_BRANCH || "main";
let updating = false;
async function checkUpdate() {
  if (updating || activeTasks.size > 0 || process.env.AUTOPILOT_AUTOUPDATE === "off") return;
  updating = true;
  try {
    const changed = await applyUpdate({ dir: path.dirname(fileURLToPath(import.meta.url)), repo: UPDATE_REPO, branch: UPDATE_BRANCH });
    if (changed.length) {
      console.log(`[worker] đã cập nhật từ GitHub (${changed.join(", ")}), khởi động lại để dùng bản mới`);
      shutdown();
    }
  } catch (e) {
    console.log(`[worker] không cập nhật được (sẽ thử lại): ${String(e?.message ?? e).slice(0, 200)}`);
  } finally {
    updating = false;
  }
}

console.log(`[worker] kết nối tới ${HUB}\n[worker] thư mục được phép: ${ROOTS.join(", ")}`);
(async function pollLoop() {
  await tick();
  setTimeout(pollLoop, nextPollMs);
})();
setTimeout(checkUpdate, 30_000);
setInterval(checkUpdate, 10 * 60_000);

function shutdown() {
  console.log("[worker] đang tắt, dừng các việc đang chạy (hub sẽ xếp lại hàng đợi)");
  for (const h of running.values()) h.kill();
  setTimeout(() => process.exit(0), 1500);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
