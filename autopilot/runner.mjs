// Chạy Claude Code CLI (đăng nhập bằng gói đăng ký, KHÔNG dùng API key) + git worktree.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { get, update, now, uid, LOGS, WORKTREES, REPOS } from "./store.mjs";

const CLAUDE_BIN = process.env.AUTOPILOT_CLAUDE_BIN || "claude";
export const running = new Map(); // taskId -> { kill() }

/** Chế độ worker (worker.mjs) gắn các hàm vào đây để báo kết quả về hub. Chế độ local để trống. */
export const hooks = {
  log: null, // (id, line) => void
  task: null, // (task, patch) => void
  scanDone: null, // async (payload) => void
  pause: null, // (untilMs) => void
};

/* ---------- tiện ích process ---------- */
function exec(cmd, args, { cwd, timeoutMs = 120_000, shell = false, input } = {}) {
  return new Promise((resolve) => {
    let out = "";
    let child;
    try {
      child = spawn(cmd, args, { cwd, shell, windowsHide: true });
    } catch (e) {
      return resolve({ code: -1, out: String(e) });
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout?.on("data", (d) => (out += d));
    child.stderr?.on("data", (d) => (out += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, out: out + String(e) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, out });
    });
    if (input != null) child.stdin.end(input);
  });
}
const git = (cwd, ...args) => exec("git", args, { cwd });
const ok = async (p) => (await p).code === 0;

export async function hasGh() {
  return (await exec("gh", ["--version"])).code === 0;
}

/* ---------- log ---------- */
const logFile = (id) => path.join(LOGS, `${id}.log`);
function logTo(id, line) {
  const text = `[${new Date().toLocaleTimeString("vi-VN")}] ${line}\n`;
  fs.appendFileSync(logFile(id), text);
  hooks.log?.(id, text);
}

/* ---------- dự án ---------- */
/** Kiểm tra repo (hoặc clone nếu là URL) và đoán cấu hình. Không ghi vào state. */
export async function detectProject({ source, name }) {
  source = String(source || "").trim().replace(/^"|"$/g, "");
  if (!source) throw new Error("Thiếu đường dẫn hoặc URL git");
  if (source.startsWith("-")) throw new Error("Đường dẫn hoặc URL không hợp lệ");
  let repoPath = source;
  let cloned = false;
  if (/^(https?:\/\/|git@|ssh:\/\/)/i.test(source)) {
    const base = source.replace(/\.git$/, "").split(/[/:]/).pop() || "repo";
    repoPath = path.join(REPOS, base);
    if (!fs.existsSync(repoPath)) {
      const r = await exec("git", ["clone", "--", source, repoPath], { timeoutMs: 600_000 });
      if (r.code !== 0) throw new Error("git clone lỗi: " + r.out.slice(-300));
      cloned = true;
    }
  }
  repoPath = path.resolve(repoPath);
  if (!fs.existsSync(repoPath)) throw new Error("Đường dẫn không tồn tại: " + repoPath);
  const top = await git(repoPath, "rev-parse", "--show-toplevel");
  if (top.code !== 0) throw new Error("Thư mục này chưa phải git repo (chạy `git init` trước)");
  const root = path.resolve(top.out.trim());

  const sym = await git(root, "symbolic-ref", "--short", "refs/remotes/origin/HEAD");
  const cur = await git(root, "rev-parse", "--abbrev-ref", "HEAD");
  const baseBranch = sym.code === 0 ? sym.out.trim().replace(/^origin\//, "") : cur.out.trim() || "main";

  // đoán lệnh kiểm tra từ package.json
  const checks = [];
  let setup = "";
  const links = [];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    if (pkg.scripts?.typecheck) checks.push("npm run typecheck");
    if (pkg.scripts?.test) checks.push("npm test");
    if (fs.existsSync(path.join(root, "node_modules"))) links.push("node_modules");
    else if (fs.existsSync(path.join(root, "package-lock.json"))) setup = "npm ci";
    if (fs.existsSync(path.join(root, "src", "generated"))) links.push("src/generated");
  } catch {}

  return {
    name: name || path.basename(root),
    path: root,
    baseBranch,
    checks,
    setup,
    links,
    push: (await git(root, "remote")).out.trim().length > 0,
    pr: true,
    autoScan: true,
    maxParallel: 1,
    lastScanDate: "",
    cloned,
  };
}

/** Chế độ local: kiểm tra rồi lưu vào state của chính tiến trình này. */
export async function addProject(input) {
  const project = { id: uid(3), ...(await detectProject(input)) };
  update((s) => s.projects.push(project));
  return project;
}

/* ---------- gọi Claude ---------- */
function summarizeTool(name, input = {}) {
  const v = input.file_path || input.command || input.pattern || input.path || "";
  return `${name} ${String(v).slice(0, 140)}`;
}

function runClaude({ id, cwd, prompt, allowed, disallowed = [], permissionMode, resume, timeoutMs }) {
  return new Promise((resolve) => {
    const args = [
      "-p",
      "--output-format", "stream-json",
      "--verbose",
      "--permission-mode", permissionMode,
      "--allowedTools", allowed.join(","),
    ];
    if (disallowed.length) args.push("--disallowedTools", disallowed.join(","));
    if (resume) args.push("--resume", resume);

    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY; // bắt buộc dùng đăng nhập gói, không tính tiền API
    delete env.ANTHROPIC_AUTH_TOKEN;

    let child;
    try {
      child = spawn(CLAUDE_BIN, args, { cwd, env, windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, text: String(e) });
    }
    const handle = { kill: () => child.kill() };
    running.set(id, handle);

    let sessionId = resume || "";
    let result = null;
    let buf = "";
    let stderr = "";
    const timer = setTimeout(() => {
      logTo(id, "⏱ Quá thời gian, dừng Claude");
      child.kill();
    }, timeoutMs);

    const onLine = (line) => {
      if (!line.trim()) return;
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      if (m.session_id) sessionId = m.session_id;
      if (m.type === "assistant") {
        for (const c of m.message?.content ?? []) {
          if (c.type === "tool_use") logTo(id, "🔧 " + summarizeTool(c.name, c.input));
          else if (c.type === "text" && c.text?.trim()) logTo(id, "💬 " + c.text.trim().slice(0, 400));
        }
      } else if (m.type === "result") {
        result = m;
      }
    };
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        onLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    });
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      running.delete(id);
      resolve({ ok: false, text: "Không chạy được claude: " + e.message });
    });
    child.on("close", () => {
      clearTimeout(timer);
      running.delete(id);
      onLine(buf);
      const text = String(result?.result ?? stderr ?? "").trim();
      const isError = !result || result.is_error === true;
      const limited = isError && /usage limit|rate limit|limit reached|quota|overloaded|credit/i.test(text + stderr);
      resolve({ ok: !isError, text, sessionId, limited });
    });
    child.stdin.end(prompt);
  });
}

/* ---------- quét dự án: báo cáo + đề xuất việc ---------- */
const READ_ONLY = ["Read", "Glob", "Grep", "Bash(git log *)", "Bash(git status *)", "Bash(git diff *)", "Bash(git branch *)"];

export async function scanProject(projectId) {
  const p = get().projects.find((x) => x.id === projectId);
  if (!p) return;
  const jobId = "scan-" + projectId;
  fs.writeFileSync(logFile(jobId), "");
  logTo(jobId, `Quét dự án ${p.name}`);

  const open = get()
    .tasks.filter((t) => t.projectId === p.id && !["done", "rejected"].includes(t.status))
    .map((t) => `- ${t.title}`)
    .join("\n");

  const prompt = `Bạn là kỹ sư trưởng đang rà soát dự án "${p.name}" (chỉ ĐỌC, không sửa gì).
Hãy xem cấu trúc, git log gần đây, TODO/FIXME, lỗi tiềm ẩn, thiếu test, vấn đề bảo mật/hiệu năng, dependency cũ.
Việc đã có trong danh sách (đừng đề xuất trùng):
${open || "(trống)"}

Trả lời bằng tiếng Việt. Kết thúc bằng ĐÚNG MỘT khối \`\`\`json theo mẫu:
{"report":"báo cáo ngắn dạng markdown (tình trạng, rủi ro, hoạt động gần đây)",
 "tasks":[{"title":"việc cụ thể, làm được trong 1 lần","description":"mô tả chi tiết, file liên quan, tiêu chí hoàn thành","priority":"high|medium|low"}]}
Tối đa 8 việc, mỗi việc nhỏ, độc lập, có thể tự làm và kiểm chứng bằng typecheck/test.`;

  const r = await runClaude({
    id: jobId,
    cwd: p.path,
    prompt,
    allowed: READ_ONLY,
    permissionMode: "default",
    timeoutMs: 20 * 60_000,
  });

  if (r.limited) pauseFor(30, "Hết hạn mức, tạm dừng 30 phút");
  const today = localDay();
  if (!r.ok) {
    logTo(jobId, "❌ " + r.text.slice(0, 300));
    if (!r.limited) update(() => (p.lastScanDate = today));
    await hooks.scanDone?.({ projectId: p.id, date: today, markScanned: !r.limited });
    return;
  }

  let parsed = null;
  const blocks = [...r.text.matchAll(/```json\s*([\s\S]*?)```/g)];
  for (const b of blocks.reverse()) {
    try {
      parsed = JSON.parse(b[1]);
      break;
    } catch {}
  }
  const proposed = [];
  update((s) => {
    p.lastScanDate = today;
    const report = {
      id: uid(),
      projectId: p.id,
      at: now(),
      text: parsed?.report ?? r.text.slice(0, 4000),
      added: 0,
    };
    const have = new Set(s.tasks.filter((t) => t.projectId === p.id).map((t) => t.title.toLowerCase()));
    for (const t of parsed?.tasks ?? []) {
      if (!t?.title || have.has(String(t.title).toLowerCase())) continue;
      s.tasks.push(newTask(p.id, t.title, t.description, t.priority, "proposed", "ai"));
      proposed.push({ title: String(t.title).slice(0, 200), description: String(t.description || "").slice(0, 8000), priority: ["high", "medium", "low"].includes(t.priority) ? t.priority : "medium" });
      report.added++;
    }
    s.reports.unshift(report);
    s.reports.length = Math.min(s.reports.length, 60);
  });
  await hooks.scanDone?.({ projectId: p.id, date: today, markScanned: true, report: String(parsed?.report ?? r.text.slice(0, 4000)).slice(0, 20000), tasks: proposed.slice(0, 8) });
  logTo(jobId, "✅ Xong");
}

export function newTask(projectId, title, description = "", priority = "medium", status = "todo", source = "user") {
  return {
    id: uid(4),
    projectId,
    title: String(title).slice(0, 200),
    description: String(description || "").slice(0, 8000),
    priority: ["high", "medium", "low"].includes(priority) ? priority : "medium",
    status,
    source,
    createdAt: now(),
    updatedAt: now(),
    attempts: 0,
  };
}

/** yyyy-mm-dd theo giờ của máy (khớp với giờ quét đã đặt) */
export function localDay() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function pauseFor(minutes, why) {
  const until = now() + minutes * 60_000;
  update((s) => (s.config.pausedUntil = until));
  hooks.pause?.(until);
  console.log(`[autopilot] ${why}`);
}

/* ---------- thực thi 1 việc ---------- */
const EDIT_TOOLS = [
  "Read", "Edit", "Write", "Glob", "Grep",
  "Bash(npm *)", "Bash(npx *)", "Bash(node *)", "Bash(git status *)", "Bash(git diff *)", "Bash(git log *)",
];
/** Mẫu báo cáo cuối của Claude: giao diện hub hiển thị đúng 3 mục này */
const REPORT_FORMAT = `Khi xong, trả lời bằng tiếng Việt, ngắn gọn, ĐÚNG theo mẫu dưới. Không nhắc tới commit hay push (hệ thống tự làm sau khi kiểm tra qua).
## Đã làm
- mỗi thay đổi một dòng, nói rõ file và tác dụng
## Cách kiểm tra
- cách người dùng tự kiểm tra kết quả (lệnh hoặc thao tác)
## Chưa kiểm chứng
- những gì bạn KHÔNG chạy thử được hoặc còn rủi ro; ghi "Không có" nếu thật sự không có`;
const FORBIDDEN = ["Bash(git push *)", "Bash(git commit *)", "Bash(git checkout *)", "Bash(git reset *)", "Bash(rm *)", "Bash(del *)", "WebFetch"];
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

function setTask(t, patch) {
  update(() => Object.assign(t, patch, { updatedAt: now() }));
  hooks.task?.(t, patch);
}

async function removeWorktree(p, wt, links) {
  for (const l of links) {
    try {
      const lp = path.join(wt, l);
      if (fs.lstatSync(lp).isSymbolicLink()) {
        // gỡ junction/symlink, không đụng dữ liệu thật
        try { fs.rmdirSync(lp); } catch { fs.unlinkSync(lp); }
      }
    } catch {}
  }
  await git(p.path, "worktree", "remove", "--force", wt);
  await git(p.path, "worktree", "prune");
}

export async function executeTask(t) {
  const p = get().projects.find((x) => x.id === t.projectId);
  if (!p) return setTask(t, { status: "failed", result: "Dự án không còn tồn tại" });

  fs.writeFileSync(logFile(t.id), "");
  const branch = `ai/${t.id}-${slug(t.title) || "task"}`;
  const wt = path.join(WORKTREES, p.id, t.id);
  const linked = [];
  setTask(t, { status: "running", branch, startedAt: now(), attempts: t.attempts + 1, result: "", prUrl: "" });
  logTo(t.id, `▶ ${t.title}`);

  try {
    // 1. worktree riêng, tách từ nhánh gốc mới nhất
    if (p.push) await git(p.path, "fetch", "origin", p.baseBranch);
    const remoteBase = `origin/${p.baseBranch}`;
    const base = (await ok(git(p.path, "rev-parse", "--verify", remoteBase))) ? remoteBase : p.baseBranch;
    if (fs.existsSync(wt)) await removeWorktree(p, wt, p.links);
    await git(p.path, "branch", "-D", branch);
    fs.mkdirSync(path.dirname(wt), { recursive: true });
    const add = await git(p.path, "worktree", "add", "-b", branch, wt, base);
    if (add.code !== 0) throw new Error("Không tạo được worktree: " + add.out.slice(-300));

    // 2. liên kết node_modules… + cài đặt
    const exclude = (await git(wt, "rev-parse", "--git-path", "info/exclude")).out.trim();
    for (const l of p.links) {
      const src = path.join(p.path, l);
      const dst = path.join(wt, l);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.rmSync(dst, { recursive: true, force: true });
      fs.symlinkSync(src, dst, "junction");
      linked.push(l);
      fs.appendFileSync(path.resolve(wt, exclude), `\n/${l}\n`);
    }
    if (p.setup) {
      logTo(t.id, `⚙ ${p.setup}`);
      const s = await exec(p.setup, [], { cwd: wt, shell: true, timeoutMs: 900_000 });
      if (s.code !== 0) throw new Error("Lệnh cài đặt lỗi:\n" + s.out.slice(-1500));
    }

    // 3. Claude làm việc + tự sửa đến khi qua kiểm tra (tối đa 3 vòng)
    const timeoutMs = get().config.taskTimeoutMin * 60_000;
    let prompt = `Bạn đang làm việc tự động trong git worktree riêng của dự án "${p.name}". Chỉ sửa trong thư mục hiện tại.
Tuân theo AGENTS.md / CLAUDE.md của dự án nếu có.

VIỆC CẦN LÀM: ${t.title}

${t.description || ""}

Quy tắc: thay đổi nhỏ nhất đủ để hoàn thành; KHÔNG commit, KHÔNG push (hệ thống sẽ làm); không xóa file ngoài phạm vi.
Chỉ chạy các lệnh kiểm tra khi cần.

${REPORT_FORMAT}`;
    let sessionId = "";
    let summary = "";
    let passed = p.checks.length === 0;
    let lastFail = "";

    for (let round = 1; round <= 3; round++) {
      logTo(t.id, `🤖 Claude vòng ${round}`);
      const r = await runClaude({
        id: t.id, cwd: wt, prompt, allowed: EDIT_TOOLS, disallowed: FORBIDDEN,
        permissionMode: "acceptEdits", resume: sessionId || undefined, timeoutMs,
      });
      if (r.limited) {
        pauseFor(30, "Hết hạn mức, xếp lại hàng đợi");
        logTo(t.id, "⏸ Hết hạn mức gói, sẽ tự chạy lại sau 30 phút");
        await removeWorktree(p, wt, linked);
        await git(p.path, "branch", "-D", branch);
        return setTask(t, { status: "approved", attempts: Math.max(0, t.attempts - 1) });
      }
      if (!r.ok) throw new Error("Claude lỗi: " + r.text.slice(0, 500));
      sessionId = r.sessionId;
      summary = r.text;

      passed = true;
      for (const c of p.checks) {
        logTo(t.id, `🧪 ${c}`);
        const res = await exec(c, [], { cwd: wt, shell: true, timeoutMs: 900_000 });
        if (res.code !== 0) {
          passed = false;
          lastFail = `${c}\n${res.out.slice(-3500)}`;
          logTo(t.id, `❌ ${c} lỗi`);
          break;
        }
        logTo(t.id, `✅ ${c}`);
      }
      if (passed) break;
      prompt = `Lệnh kiểm tra bị lỗi, hãy sửa nguyên nhân gốc (không tắt/bỏ qua kiểm tra):\n\n${lastFail}\n\nKhi xong, viết lại bản báo cáo ĐẦY ĐỦ cho toàn bộ thay đổi của việc này (không chỉ phần vừa sửa), theo đúng mẫu:\n${REPORT_FORMAT}`;
    }
    if (!passed) throw new Error("Không qua kiểm tra sau 3 vòng:\n" + lastFail.slice(-1200));

    // 4. commit + diff + push + PR
    const st = await git(wt, "status", "--porcelain");
    if (!st.out.trim()) {
      await removeWorktree(p, wt, linked);
      await git(p.path, "branch", "-D", branch);
      return setTask(t, { status: "done", result: "Không có thay đổi nào. " + summary.slice(0, 500) });
    }
    await git(wt, "add", "-A");
    const msg = `${t.title}\n\n${summary.slice(0, 1200)}\n\n(Autopilot task ${t.id})`;
    const cm = await exec("git", ["commit", "-m", msg], { cwd: wt });
    if (cm.code !== 0) throw new Error("git commit lỗi: " + cm.out.slice(-400));

    const stat = (await git(wt, "diff", "--stat=200,160", `${base}...HEAD`)).out.trim();
    const diff = (await git(wt, "diff", `${base}...HEAD`)).out;
    fs.writeFileSync(path.join(LOGS, `${t.id}.diff`), diff.slice(0, 400_000));

    let prUrl = "";
    let pushNote = "Chỉ commit trên nhánh local (dự án chưa bật push)";
    if (p.push) {
      const ps = await git(wt, "push", "-u", "origin", branch);
      if (ps.code !== 0) throw new Error("git push lỗi: " + ps.out.slice(-400));
      pushNote = `Đã push nhánh ${branch}`;
      if (p.pr && (await hasGh())) {
        const pr = await exec(
          "gh",
          ["pr", "create", "--base", p.baseBranch, "--head", branch, "--title", t.title, "--body", `${summary.slice(0, 3000)}\n\n_Tạo tự động bởi Autopilot (task ${t.id})_`],
          { cwd: wt },
        );
        prUrl = (pr.out.match(/https?:\/\/\S+/) || [""])[0];
        if (!prUrl) logTo(t.id, "⚠ Không tạo được PR: " + pr.out.slice(-200));
      }
    }
    logTo(t.id, `📦 ${pushNote}${prUrl ? " · " + prUrl : ""}`);
    await removeWorktree(p, wt, linked);
    setTask(t, { status: "review", result: summary.slice(0, 3000), stat, prUrl, pushNote });
  } catch (e) {
    logTo(t.id, "❌ " + (e?.message || e));
    try {
      await removeWorktree(p, wt, linked);
      await git(p.path, "branch", "-D", branch);
    } catch {}
    setTask(t, { status: "failed", result: String(e?.message || e).slice(0, 2000) });
  }
}

export async function cleanupTask(t) {
  const p = get().projects.find((x) => x.id === t.projectId);
  if (!p) return;
  await removeWorktree(p, path.join(WORKTREES, p.id, t.id), p.links);
}
