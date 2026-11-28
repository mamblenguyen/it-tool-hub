// Tự cập nhật worker từ GitHub: tải các file của worker ở nhánh chính, kiểm tra cú pháp, thay file rồi báo worker khởi động lại.
// Không chạy git, không cần token riêng: dùng `gh` đã đăng nhập (repo riêng tư cũng được), không có thì thử tải công khai.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const UPDATE_FILES = ["worker.mjs", "runner.mjs", "store.mjs", "server.mjs", "ui.html", "updater.mjs", "news.mjs"];

async function fetchWithGh(repo, branch, file) {
  const { stdout } = await run("gh", ["api", "-H", "Accept: application/vnd.github.raw", `repos/${repo}/contents/autopilot/${file}?ref=${branch}`], {
    maxBuffer: 5_000_000,
    timeout: 30_000,
  });
  return stdout;
}

async function fetchPublic(repo, branch, file) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/${branch}/autopilot/${file}`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

export async function defaultFetch(repo, branch, file) {
  try {
    return await fetchWithGh(repo, branch, file);
  } catch {
    return await fetchPublic(repo, branch, file);
  }
}

async function syntaxOk(file, content) {
  if (!file.endsWith(".mjs")) return content.trim().length > 0;
  const tmp = path.join(path.dirname(file), `.check-${path.basename(file)}`);
  fs.writeFileSync(tmp, content);
  try {
    await run(process.execPath, ["--check", tmp], { timeout: 20_000 });
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Trả về danh sách file đã đổi ([] = đang là bản mới nhất). Tải TẤT CẢ file trước, chỉ thay khi mọi file hợp lệ,
 * nên mạng đứt giữa chừng hay một bản lỗi cú pháp không làm hỏng worker đang chạy.
 */
export async function applyUpdate({ dir, repo, branch = "main", files = UPDATE_FILES, fetchFile = defaultFetch }) {
  const next = new Map();
  for (const f of files) {
    const content = await fetchFile(repo, branch, f);
    if (typeof content !== "string" || !(await syntaxOk(path.join(dir, f), content))) throw new Error(`File ${f} tải về không hợp lệ, bỏ qua cập nhật`);
    next.set(f, content);
  }
  const changed = [];
  for (const [f, content] of next) {
    let cur = "";
    try {
      cur = fs.readFileSync(path.join(dir, f), "utf8");
    } catch {}
    if (cur !== content) changed.push(f);
  }
  for (const f of changed) {
    const target = path.join(dir, f);
    const tmp = `${target}.new`;
    fs.writeFileSync(tmp, next.get(f));
    fs.renameSync(tmp, target);
  }
  return changed;
}
