// Lịch Desktop: cửa sổ Electron trong suốt, không viền, hiển thị trang /calendar-widget của IT Tool Hub.
// Toàn bộ giao diện và dữ liệu (ghi chú trong localStorage) nằm ở web; file này chỉ lo cửa sổ, khay hệ thống và tự khởi động.
import { app, BrowserWindow, ipcMain, Menu, powerMonitor, Tray, nativeImage, screen, session, shell } from "electron";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ICON = path.join(here, "icon.png");
const DEFAULT_URL = "http://localhost:3000/calendar-widget";
const SIZES = { small: [440, 600], medium: [560, 780], large: [760, 940] };
const RETRY_MS = 30_000;
const PRELOAD = path.join(here, "preload.cjs");
// chỉ nhận ảnh nền do chính web của app phục vụ, ví dụ /wallpapers/calendar-nebula.svg
const WALLPAPER_PATH = /^\/wallpapers\/[\w-]+\.svg$/;

// Windows cần AppUserModelID để thông báo hiển thị đúng tên app
app.setAppUserModelId("com.ittoolhub.calendar-widget");

if (!app.requestSingleInstanceLock()) app.quit();

const configFile = () => path.join(app.getPath("userData"), "config.json");
const stateFile = () => path.join(app.getPath("userData"), "window-state.json");

function readJson(file, fallback) {
  try {
    return { ...fallback, ...JSON.parse(readFileSync(file, "utf8")) };
  } catch {
    return { ...fallback };
  }
}
function writeJson(file, value) {
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(value, null, 2));
  } catch (error) {
    console.error("Không ghi được", file, error);
  }
}

// Thứ tự ưu tiên địa chỉ: biến môi trường CALENDAR_URL → --url=... → config.json → mặc định
function loadConfig() {
  const stored = readJson(configFile(), { url: DEFAULT_URL, alwaysOnTop: false, clickThrough: false, size: "medium" });
  const arg = process.argv.find((a) => a.startsWith("--url="))?.slice(6);
  return { ...stored, url: process.env.CALENDAR_URL || arg || stored.url };
}

let cfg;
let win = null;
let tray = null;
let retryTimer = null;
let quitting = false;

// không ghi đè url trong file bằng địa chỉ tạm từ biến môi trường / tham số dòng lệnh
const saveConfig = () => {
  const stored = readJson(configFile(), { url: DEFAULT_URL });
  writeJson(configFile(), { url: stored.url, alwaysOnTop: cfg.alwaysOnTop, clickThrough: cfg.clickThrough, size: cfg.size });
};

function isAppUrl(url) {
  try {
    return new URL(url).origin === new URL(cfg.url).origin;
  } catch {
    return false;
  }
}


// ---------- Hình nền màn hình (Windows) ----------
const wallpaperStateFile = () => path.join(app.getPath("userData"), "wallpaper-state.json");
const wallpaperDir = () => path.join(app.getPath("userData"), "wallpapers");

/** Chạy PowerShell (mã hoá base64 để không phải escape); giá trị truyền qua biến môi trường */
function powershell(script, env = {}) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(script, "utf16le").toString("base64");
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], { env: { ...process.env, ...env }, windowsHide: true, timeout: 30_000 }, (error, stdout) => (error ? reject(error) : resolve(String(stdout).trim())));
  });
}

const SET_WALLPAPER_PS = `
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public class CalWp { [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool SystemParametersInfo(int a, int b, string c, int d); }'
if (-not [CalWp]::SystemParametersInfo(20, 0, $env:CAL_WP_PATH, 3)) { exit 1 }
`;
const GET_WALLPAPER_PS = `(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop').WallPaper`;

/** Vẽ ảnh SVG thành PNG đúng độ phân giải màn hình chính (Windows chỉ nhận ảnh bitmap), có nhớ lại để lần sau không vẽ lại */
async function renderWallpaper(svgUrl, name) {
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.size;
  const file = path.join(wallpaperDir(), `${name}-v${app.getVersion()}-${Math.round(width * display.scaleFactor)}x${Math.round(height * display.scaleFactor)}.png`);
  if (existsSync(file)) return file;
  const offscreen = new BrowserWindow({ show: false, width, height, useContentSize: true, frame: false, enableLargerThanScreen: true, webPreferences: { sandbox: true, backgroundThrottling: false } });
  try {
    const html = `<!doctype html><body style="margin:0;background:#000"><img id="i" src="${svgUrl}" style="display:block;width:100vw;height:100vh;object-fit:cover">`;
    await offscreen.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await offscreen.webContents.executeJavaScript(`document.getElementById("i").decode().then(() => true)`);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const image = await offscreen.webContents.capturePage();
    mkdirSync(wallpaperDir(), { recursive: true });
    writeFileSync(file, image.toPNG());
  } finally {
    offscreen.destroy();
  }
  return file;
}

async function setDesktopWallpaper(file) {
  const state = readJson(wallpaperStateFile(), {});
  if (!state.original) {
    // nhớ hình nền hiện tại của người dùng (một lần) để khôi phục được
    const current = await powershell(GET_WALLPAPER_PS).catch(() => "");
    if (current && !current.startsWith(wallpaperDir())) writeJson(wallpaperStateFile(), { ...state, original: current });
  }
  await powershell(SET_WALLPAPER_PS, { CAL_WP_PATH: file });
}

async function restoreDesktopWallpaper() {
  const { original } = readJson(wallpaperStateFile(), {});
  if (!original || !existsSync(original)) throw new Error("không còn biết hình nền cũ");
  await powershell(SET_WALLPAPER_PS, { CAL_WP_PATH: original });
}

const fromAppPage = (event) => isAppUrl(event.senderFrame?.url ?? "");
const errorText = (error) => String(error?.message ?? error).slice(0, 160);

function registerWallpaperIpc() {
  ipcMain.handle("wallpaper:set", async (event, wallpaperPath) => {
    if (!fromAppPage(event) || !WALLPAPER_PATH.test(wallpaperPath)) return { ok: false, error: "yêu cầu không hợp lệ" };
    if (process.platform !== "win32") return { ok: false, error: "chỉ hỗ trợ Windows" };
    try {
      const url = new URL(wallpaperPath, cfg.url).href;
      const file = await renderWallpaper(url, path.basename(wallpaperPath, ".svg"));
      await setDesktopWallpaper(file);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  });
  ipcMain.handle("wallpaper:restore", async (event) => {
    if (!fromAppPage(event)) return { ok: false, error: "yêu cầu không hợp lệ" };
    try {
      await restoreDesktopWallpaper();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  });
}

/** Vị trí đã lưu nếu còn nằm trong một màn hình đang cắm; không thì góc trên bên phải màn hình chính */
function initialBounds() {
  const [w, h] = SIZES[cfg.size] ?? SIZES.medium;
  const saved = readJson(stateFile(), {});
  if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    const visible = screen.getAllDisplays().some((d) => {
      const b = d.workArea;
      return saved.x + 80 > b.x && saved.x < b.x + b.width - 80 && saved.y >= b.y - 10 && saved.y < b.y + b.height - 80;
    });
    if (visible) return { x: saved.x, y: saved.y, width: Number.isFinite(saved.width) ? saved.width : w, height: Number.isFinite(saved.height) ? saved.height : h };
  }
  const area = screen.getPrimaryDisplay().workArea;
  return { x: area.x + area.width - w - 24, y: area.y + 24, width: w, height: h };
}

function applyMode() {
  if (!win) return;
  win.setAlwaysOnTop(cfg.alwaysOnTop, "floating");
  win.setIgnoreMouseEvents(cfg.clickThrough, { forward: true });
}

function loadWidget() {
  if (!win) return;
  clearTimeout(retryTimer);
  win.loadURL(cfg.url).catch(() => {
    /* did-fail-load xử lý bên dưới */
  });
}

function createWindow() {
  win = new BrowserWindow({
    ...initialBounds(),
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    title: "Lịch Desktop",
    icon: ICON,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, preload: PRELOAD },
  });
  win.once("ready-to-show", () => win?.show());
  applyMode();

  let saveTimer;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => win && !win.isDestroyed() && writeJson(stateFile(), win.getBounds()), 400);
  };
  win.on("move", persist);
  win.on("resize", persist);
  win.on("close", (event) => {
    // đóng cửa sổ = ẩn xuống khay; chỉ thoát thật bằng menu khay
    if (!quitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => {
    win = null;
  });

  // chỉ cho điều hướng trong trang lịch; link ngoài mở bằng trình duyệt mặc định
  win.webContents.on("will-navigate", (event, url) => {
    if (isAppUrl(url) || url.startsWith("file:")) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("did-fail-load", (_event, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* ERR_ABORTED */ || url.startsWith("file:")) return;
    win?.loadFile(path.join(here, "error.html"), { query: { url: cfg.url } });
    clearTimeout(retryTimer);
    retryTimer = setTimeout(loadWidget, RETRY_MS);
  });
  win.webContents.on("did-finish-load", () => {
    if (win && isAppUrl(win.webContents.getURL())) clearTimeout(retryTimer);
  });

  loadWidget();
}

function showWindow() {
  if (!win) createWindow();
  else {
    win.show();
    win.focus();
  }
}

function setSize(name) {
  cfg.size = name;
  saveConfig();
  const [width, height] = SIZES[name];
  win?.setBounds({ ...win.getBounds(), width, height });
}

function buildMenu() {
  const sizeItem = (label, name) => ({ label, type: "radio", checked: cfg.size === name, click: () => setSize(name) });
  return Menu.buildFromTemplate([
    { label: "Hiện / ẩn lịch", click: () => (win?.isVisible() ? win.hide() : showWindow()) },
    { type: "separator" },
    { label: "Kích thước", submenu: [sizeItem("Nhỏ", "small"), sizeItem("Vừa", "medium"), sizeItem("Lớn", "large")] },
    {
      label: "Luôn nổi trên cùng",
      type: "checkbox",
      checked: cfg.alwaysOnTop,
      click: (item) => {
        cfg.alwaysOnTop = item.checked;
        saveConfig();
        applyMode();
      },
    },
    {
      label: "Chế độ chỉ xem (chuột xuyên qua)",
      type: "checkbox",
      checked: cfg.clickThrough,
      click: (item) => {
        cfg.clickThrough = item.checked;
        saveConfig();
        applyMode();
      },
    },
    {
      label: "Khởi động cùng Windows",
      type: "checkbox",
      checked: app.getLoginItemSettings().openAtLogin,
      enabled: app.isPackaged,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
    },
    { type: "separator" },
    { label: "Tải lại lịch", click: loadWidget },
    { label: "Khôi phục hình nền màn hình cũ", click: () => void restoreDesktopWallpaper().catch((error) => console.error("Khôi phục hình nền:", error)) },
    {
      label: "Mở file cấu hình (đổi địa chỉ)",
      click: () => {
        saveConfig();
        shell.openPath(configFile());
      },
    },
    { type: "separator" },
    {
      label: "Thoát",
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ]);
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip("Lịch Desktop");
  tray.on("click", () => (win?.isVisible() ? win.hide() : showWindow()));
  // dựng lại menu mỗi lần mở để trạng thái các ô chọn luôn đúng
  tray.on("right-click", () => tray.popUpContextMenu(buildMenu()));
  tray.setContextMenu(buildMenu());
}

app.on("second-instance", showWindow);

app.whenReady().then(() => {
  cfg = loadConfig();
  if (!existsSync(configFile())) saveConfig(); // tạo sẵn file để người dùng sửa địa chỉ

  // chỉ cho trang lịch dùng thông báo; mọi quyền khác (camera, mic, vị trí…) bị từ chối
  const allow = (permission, requestingUrl) => permission === "notifications" && isAppUrl(requestingUrl ?? "");
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => callback(allow(permission, details.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => allow(permission, origin));

  registerWallpaperIpc();
  createWindow();
  createTray();

  // máy thức dậy sau khi ngủ: tải lại để nhận bản web mới và đặt lại bộ đếm nhắc việc
  powerMonitor.on("resume", loadWidget);
});

// ở lại trong khay khi đóng cửa sổ
app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  quitting = true;
});
