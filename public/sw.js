// Service worker của IT Tool Hub (PWA). Viết tay, không thư viện. Đăng ký ở src/components/pwa/PwaProvider.tsx.
//
// Nguyên tắc:
//  - KHÔNG cache trang HTML, API, Server Action hay dữ liệu RSC: chúng chứa dữ liệu riêng của người đăng nhập và phải luôn mới
//    (máy dùng chung không được thấy trang của người khác). Mất mạng khi mở trang → hiện /offline.html.
//  - Cache file tĩnh có hash của Next.js (/_next/static, không bao giờ đổi nội dung) → mở app nhanh hơn.
//  - Cache tài nguyên tĩnh lớn của các tool (từ điển game, thumbnail, icon, bài nghe mẫu) theo kiểu "stale-while-revalidate":
//    dùng bản đã có ngay, tải bản mới ở nền.
//  - Không can thiệp request sang tên miền khác (mô hình AI trên huggingface.co / jsdelivr...): các thư viện đó tự cache.
//  - Đổi CACHE_VERSION khi đổi chiến lược cache: bản cũ bị xoá khi service worker mới kích hoạt.

const CACHE_VERSION = "v3";
const SHELL_CACHE = `hub-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `hub-static-${CACHE_VERSION}`;
const ASSET_CACHE = `hub-assets-${CACHE_VERSION}`;
const OFFLINE_URL = "/offline.html";
const SHELL_FILES = [OFFLINE_URL, "/icons/icon-192.png"];

/** Tài nguyên tĩnh lớn, dùng chung cho mọi người (không chứa dữ liệu riêng). */
const ASSET_PREFIXES = ["/games/word-quest/dictionary/", "/games/word-quest/thumbnail.svg", "/thumbnails/", "/icons/", "/listen-fill-data/"];
/** Giới hạn số file trong cache tài nguyên (từ điển tách 300+ file nhỏ) */
const ASSET_LIMIT = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)));
  // lần cài đầu tiên: kích hoạt ngay. Bản cập nhật: chờ người dùng bấm "Tải lại" (message SKIP_WAITING).
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const keep = new Set([SHELL_CACHE, STATIC_CACHE, ASSET_CACHE]);
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith("hub-") && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

/** Trang (điều hướng): luôn lấy từ mạng; mất mạng → trang offline. */
async function networkFirstPage(request) {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(OFFLINE_URL)) || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

/** File có hash: lấy cache, chưa có thì tải và cache. */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

/** Tài nguyên lớn: trả bản cache ngay (nếu có), đồng thời cập nhật ở nền. */
async function staleWhileRevalidate(event) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(event.request);
  const network = fetch(event.request)
    .then(async (response) => {
      if (response.ok && response.status === 200) {
        await cache.put(event.request, response.clone());
        await trim(ASSET_CACHE, ASSET_LIMIT);
      }
      return response;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return network;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return; // Server Action, upload...: để trình duyệt xử lý bình thường
  const url = new URL(request.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return;
  if (url.origin !== self.location.origin) return; // mô hình AI, CDN: thư viện tự cache
  if (request.headers.get("range")) return; // phát audio có tua (Range) → không qua cache
  if (url.pathname.startsWith("/api/") || url.searchParams.has("_rsc") || request.headers.get("RSC") === "1") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

// ---------- Thông báo đẩy (Nhắc việc) ----------
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "IT Tool Hub", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // chỉ mở trang của chính ứng dụng
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      for (const client of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) {
        if (client.url === url && "focus" in client) return client.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});
