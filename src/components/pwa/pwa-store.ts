"use client";

// Trạng thái PWA dùng chung (đọc bằng useSyncExternalStore): sự kiện cài đặt, đã cài chưa, có bản cập nhật không.
// Sự kiện "beforeinstallprompt" có thể đến TRƯỚC khi nút "Cài ứng dụng" hiện ra, nên được giữ ở cấp module.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export type Platform = "chromium" | "ios" | "safari-mac" | "other";
export type PwaState = {
  /** Chrome / Edge cho phép mở hộp thoại cài đặt */
  canPrompt: boolean;
  /** Đang chạy như ứng dụng đã cài (cửa sổ riêng) */
  standalone: boolean;
  /** Có phiên bản mới của service worker đang chờ */
  updateReady: boolean;
  platform: Platform;
};

const SERVER_STATE: PwaState = { canPrompt: false, standalone: false, updateReady: false, platform: "other" };
let state: PwaState = SERVER_STATE;
let installEvent: InstallEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let started = false;
const listeners = new Set<() => void>();

const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const pwaStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => state,
  getServer: () => SERVER_STATE,
};

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/Chrome|Chromium|Edg\//.test(ua)) return "chromium";
  if (/Safari/.test(ua) && ua.includes("Macintosh")) return "safari-mac";
  return "other";
}

const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: window-controls-overlay)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Gọi một lần ở client (PwaProvider). */
export function startPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  set({ platform: detectPlatform(), standalone: isStandalone() });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // hiện nút "Cài ứng dụng" của Hub thay cho thanh gợi ý mặc định
    installEvent = e as InstallEvent;
    set({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    set({ canPrompt: false, standalone: true });
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", () => set({ standalone: isStandalone() }));

  // Ứng dụng đã cài: xin trình duyệt giữ lâu dài dữ liệu đã tải (mô hình AI vài trăm MB, từ điển game)
  if (isStandalone()) void navigator.storage?.persist?.().catch(() => false);

  // Service worker chỉ ở bản production (tránh cache gây khó khi phát triển)
  if (process.env.NODE_ENV !== "production") {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.getRegistrations().then((items) => Promise.all(items.map((item) => item.unregister()))).catch(() => undefined);
    if ("caches" in window) void caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("hub-")).map((key) => caches.delete(key)))).catch(() => undefined);
    return;
  }
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker
    .register("/sw.js", { scope: "/", updateViaCache: "none" })
    .then((registration) => {
      const watch = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          // bản mới đã cài xong trong khi trang đang được bản cũ điều khiển → hỏi người dùng tải lại
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            waitingWorker = worker;
            set({ updateReady: true });
          }
        });
      };
      if (registration.waiting && navigator.serviceWorker.controller) {
        waitingWorker = registration.waiting;
        set({ updateReady: true });
      }
      registration.addEventListener("updatefound", () => watch(registration.installing));
      // kiểm tra bản mới mỗi giờ (tab mở lâu)
      setInterval(() => void registration.update().catch(() => undefined), 60 * 60 * 1000);
    })
    .catch(() => undefined);

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !waitingWorker) return;
    reloading = true;
    window.location.reload();
  });
}

/** Mở hộp thoại cài đặt của trình duyệt (Chrome / Edge). Trả về true nếu người dùng đồng ý. */
export async function promptInstall(): Promise<boolean> {
  if (!installEvent) return false;
  await installEvent.prompt();
  const { outcome } = await installEvent.userChoice;
  installEvent = null;
  set({ canPrompt: false });
  return outcome === "accepted";
}

/** Kích hoạt bản service worker mới rồi tải lại trang. */
export function applyUpdate() {
  if (!waitingWorker) return window.location.reload();
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
}
