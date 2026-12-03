// Cầu nối tối thiểu giữa trang lịch (web) và app: chỉ đổi / khôi phục hình nền màn hình.
// Quyền kiểm tra nằm ở main.mjs (chỉ nhận từ trang của app, chỉ nhận ảnh /wallpapers/*.svg).
// Preload chạy trong sandbox nên bắt buộc dùng CommonJS require
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("calendarDesktop", {
  setWallpaper: (wallpaperPath) => ipcRenderer.invoke("wallpaper:set", String(wallpaperPath)),
  restoreWallpaper: () => ipcRenderer.invoke("wallpaper:restore"),
});
