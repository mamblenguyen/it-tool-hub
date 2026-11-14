// Tạo toàn bộ icon của IT Tool Hub từ logo gốc (assets/brand/logo-source.png, 1536×1024, nền xanh đen bán trong suốt).
//   node scripts/pwa/build-icons.mjs [đường dẫn trình duyệt Chromium/Edge]
// Dùng trình duyệt headless để cắt / bo góc / chuyển kích thước (không cần thư viện xử lý ảnh).
//
// Đầu ra:
//   public/icons/icon-192.png, icon-512.png   icon thường: cắt vuông quanh biểu tượng, bo góc trong suốt
//   public/icons/maskable-512.png             Android "maskable": biểu tượng trong vùng an toàn, nền tràn viền
//   src/app/icon.png                          favicon (Next.js tự thêm <link rel="icon">)
//   src/app/apple-icon.png                    iPhone / iPad 180×180, nền đặc (iOS tự bo góc, không hỗ trợ trong suốt)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE = path.resolve("assets/brand/logo-source.png");
// Vị trí biểu tượng trong logo gốc (đo bằng phân tích điểm ảnh): tâm và cạnh khung bo góc có viền phát sáng
const LOGO = { width: 1536, height: 1024, centerX: 765, centerY: 498, box: 900 };
const BACKGROUND = "radial-gradient(circle at 50% 46%, #0b1f7a 0%, #06104a 38%, #030722 70%, #01020d 100%)";

const browser =
  process.argv[2] ??
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p) => fs.existsSync(p));
if (!browser) throw new Error("Không tìm thấy Edge / Chrome. Truyền đường dẫn trình duyệt làm tham số.");
if (!fs.existsSync(SOURCE)) throw new Error(`Thiếu logo gốc: ${SOURCE}`);

const work = fs.mkdtempSync(path.join(os.tmpdir(), "hub-icons-"));
const src = pathToFileURL(SOURCE).href;

/**
 * size: cạnh ảnh ra · fill: tỉ lệ khung biểu tượng (box) so với cạnh · radius: bo góc (%) · background: nền (null = trong suốt)
 */
function render(out, { size, fill, radius, background }) {
  const scale = (size * fill) / LOGO.box;
  const left = size / 2 - LOGO.centerX * scale;
  const top = size / 2 - LOGO.centerY * scale;
  const html = `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;overflow:hidden;border-radius:${radius}%;position:relative;background:${background ?? "transparent"}">
<img src="${src}" style="position:absolute;left:${left}px;top:${top}px;width:${LOGO.width * scale}px;height:${LOGO.height * scale}px">
</div></body></html>`;
  const page = path.join(work, `${path.basename(out)}.html`);
  fs.writeFileSync(page, html);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--default-background-color=00000000",
    `--user-data-dir=${path.join(work, "profile")}`, `--window-size=${size},${size}`, `--screenshot=${path.resolve(out)}`, pathToFileURL(page).href,
  ], { stdio: "ignore" });
  console.log(`✓ ${out} (${size}×${size})`);
}

render("public/icons/icon-192.png", { size: 192, fill: 1, radius: 20, background: null });
render("public/icons/icon-512.png", { size: 512, fill: 1, radius: 20, background: null });
render("src/app/icon.png", { size: 192, fill: 1, radius: 20, background: null });
render("public/icons/maskable-512.png", { size: 512, fill: 0.74, radius: 0, background: BACKGROUND });
render("src/app/apple-icon.png", { size: 180, fill: 1, radius: 0, background: "#030722" });
fs.rmSync(work, { recursive: true, force: true });
