// Autopilot: dashboard + hàng đợi + worker. Chạy: npm run autopilot
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { get, update, now, LOGS } from "./store.mjs";
import { addProject, scanProject, executeTask, cleanupTask, newTask, running, localDay } from "./runner.mjs";

const PORT = Number(process.env.AUTOPILOT_PORT || 4777);
const HOST = process.env.AUTOPILOT_HOST || "127.0.0.1";
const LOOPBACK = ["127.0.0.1", "localhost", "::1"].includes(HOST);
const UI = path.join(import.meta.dirname, "ui.html");

// Việc đang chạy khi tiến trình bị tắt đột ngột → xếp lại hàng đợi
update((s) => {
  for (const t of s.tasks) if (t.status === "running") t.status = "approved";
});

/* ---------- worker ---------- */
const scanQueue = [];
const scanning = new Set();
const busyProjects = new Set();
let active = 0;
const PRIORITY = { high: 0, medium: 1, low: 2 };

function pump() {
  const s = get();
  if (now() < s.config.pausedUntil) return;

  // lịch quét hằng ngày
  const [hh, mm] = s.config.scanTime.split(":").map(Number);
  const d = new Date();
  const today = localDay();
  if (d.getHours() * 60 + d.getMinutes() >= hh * 60 + mm) {
    for (const p of s.projects) {
      if (p.autoScan && p.lastScanDate !== today && !scanQueue.includes(p.id) && !scanning.has(p.id)) scanQueue.push(p.id);
    }
  }

  while (active < s.config.maxParallel) {
    const sid = scanQueue.find((id) => !busyProjects.has(id));
    if (sid) {
      scanQueue.splice(scanQueue.indexOf(sid), 1);
      start(sid, () => scanProject(sid), scanning);
      continue;
    }
    const next = s.tasks
      .filter((t) => t.status === "approved" && !busyProjects.has(t.projectId))
      .sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || (a.approvedAt ?? 0) - (b.approvedAt ?? 0))[0];
    if (!next) break;
    start(next.projectId, () => executeTask(next), null);
  }
}

function start(projectId, job, set) {
  active++;
  busyProjects.add(projectId); // mỗi dự án 1 việc tại một thời điểm → không đụng nhau
  set?.add(projectId);
  Promise.resolve()
    .then(job)
    .catch((e) => console.error("[autopilot] job lỗi:", e))
    .finally(() => {
      active--;
      busyProjects.delete(projectId);
      set?.delete(projectId);
    });
}
setInterval(pump, 3000);

/* ---------- API ---------- */
const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "content-type": type + "; charset=utf-8", "cache-control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      try {
        resolve(b ? JSON.parse(b) : {});
      } catch {
        resolve({});
      }
    });
  });
const tail = (file, max = 60_000) => {
  try {
    const t = fs.readFileSync(file, "utf8");
    return t.length > max ? "…" + t.slice(-max) : t;
  } catch {
    return "";
  }
};

async function api(req, res, url) {
  const s = get();
  const p = url.pathname;
  const m = req.method;
  const body = m === "GET" ? {} : await readBody(req);
  const task = (id) => s.tasks.find((t) => t.id === id);

  if (p === "/api/state" && m === "GET") {
    const { token, ...config } = s.config;
    return send(res, 200, {
      config,
      paused: now() < s.config.pausedUntil,
      projects: s.projects,
      tasks: s.tasks,
      reports: s.reports.slice(0, 30),
      active: [...running.keys()],
      scanning: [...scanning],
    });
  }
  if (p === "/api/projects" && m === "POST") {
    try {
      return send(res, 200, await addProject(body));
    } catch (e) {
      return send(res, 400, { error: e.message });
    }
  }
  const pm = p.match(/^\/api\/projects\/(\w+)$/);
  if (pm) {
    const proj = s.projects.find((x) => x.id === pm[1]);
    if (!proj) return send(res, 404, { error: "not found" });
    if (m === "PATCH") {
      update(() => {
        for (const k of ["name", "baseBranch", "setup"]) if (typeof body[k] === "string") proj[k] = body[k].trim();
        for (const k of ["checks", "links"]) if (Array.isArray(body[k])) proj[k] = body[k].map(String).map((x) => x.trim()).filter(Boolean);
        for (const k of ["push", "pr", "autoScan"]) if (typeof body[k] === "boolean") proj[k] = body[k];
      });
      return send(res, 200, proj);
    }
    if (m === "DELETE") {
      update((st) => {
        st.projects = st.projects.filter((x) => x.id !== proj.id);
        st.tasks = st.tasks.filter((t) => t.projectId !== proj.id);
      });
      return send(res, 200, { ok: true });
    }
  }
  if (p === "/api/scan" && m === "POST") {
    if (!s.projects.some((x) => x.id === body.projectId)) return send(res, 404, { error: "not found" });
    if (!scanQueue.includes(body.projectId) && !scanning.has(body.projectId)) scanQueue.push(body.projectId);
    update((st) => (st.config.pausedUntil = 0));
    return send(res, 200, { ok: true });
  }
  if (p === "/api/tasks" && m === "POST") {
    if (!s.projects.some((x) => x.id === body.projectId) || !String(body.title || "").trim())
      return send(res, 400, { error: "Thiếu dự án hoặc tiêu đề" });
    const t = newTask(body.projectId, String(body.title).trim(), body.description, body.priority, "todo", "user");
    update((st) => st.tasks.push(t));
    return send(res, 200, t);
  }
  if (p === "/api/tasks/approve" && m === "POST") {
    let n = 0;
    update(() => {
      for (const id of body.ids ?? []) {
        const t = task(id);
        if (t && ["proposed", "todo", "failed", "rejected"].includes(t.status)) {
          t.status = "approved";
          t.approvedAt = now();
          t.updatedAt = now();
          n++;
        }
      }
    });
    return send(res, 200, { approved: n });
  }
  const tm = p.match(/^\/api\/tasks\/(\w+)(?:\/(\w+))?$/);
  if (tm) {
    const t = task(tm[1]);
    if (!t) return send(res, 404, { error: "not found" });
    const act = tm[2];
    if (m === "GET" && act === "log") return send(res, 200, tail(path.join(LOGS, `${t.id}.log`)), "text/plain");
    if (m === "GET" && act === "diff") return send(res, 200, tail(path.join(LOGS, `${t.id}.diff`), 300_000), "text/plain");
    if (m === "POST" && act === "reject") {
      if (t.status === "running") running.get(t.id)?.kill();
      update(() => Object.assign(t, { status: "rejected", updatedAt: now() }));
      return send(res, 200, t);
    }
    if (m === "POST" && act === "done") {
      await cleanupTask(t);
      update(() => Object.assign(t, { status: "done", updatedAt: now() }));
      return send(res, 200, t);
    }
    if (m === "PATCH") {
      update(() => {
        if (typeof body.title === "string" && body.title.trim()) t.title = body.title.trim().slice(0, 200);
        if (typeof body.description === "string") t.description = body.description.slice(0, 8000);
        if (["high", "medium", "low"].includes(body.priority)) t.priority = body.priority;
        t.updatedAt = now();
      });
      return send(res, 200, t);
    }
    if (m === "DELETE") {
      if (t.status === "running") running.get(t.id)?.kill();
      update((st) => (st.tasks = st.tasks.filter((x) => x.id !== t.id)));
      return send(res, 200, { ok: true });
    }
  }
  if (p === "/api/pause" && m === "POST") {
    update((st) => (st.config.pausedUntil = body.minutes > 0 ? now() + body.minutes * 60_000 : 0));
    return send(res, 200, { ok: true });
  }
  if (p === "/api/config" && m === "POST") {
    update((st) => {
      if (/^\d{2}:\d{2}$/.test(body.scanTime)) st.config.scanTime = body.scanTime;
      if (body.maxParallel >= 1 && body.maxParallel <= 5) st.config.maxParallel = Math.floor(body.maxParallel);
    });
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: "not found" });
}

/* ---------- HTTP ---------- */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    // chống DNS-rebinding khi chỉ chạy local
    if (LOOPBACK && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || ""))
      return send(res, 403, { error: "bad host" });
    if (url.pathname === "/" || url.pathname === "/index.html")
      return send(res, 200, fs.readFileSync(UI, "utf8"), "text/html");
    if (url.pathname.startsWith("/api/")) {
      if (req.headers["x-token"] !== get().config.token) return send(res, 401, { error: "unauthorized" });
      return await api(req, res, url);
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e?.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\nAutopilot đang chạy: http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}/?token=${get().config.token}\n`);
});
