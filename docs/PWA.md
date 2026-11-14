# IT Tool Hub — Ứng dụng cài trên máy (PWA)

IT Tool Hub cài được như một ứng dụng: có biểu tượng trên Desktop / Start Menu / Dock / màn hình chính, mở trong cửa sổ riêng (không thanh địa chỉ), chuột phải vào biểu tượng để mở nhanh Translate Studio, Công việc, Giọng nói, Word Quest. Không cần tải file cài đặt, không tốn phí, tự cập nhật mỗi lần deploy.

## Cách cài

| Thiết bị | Cách cài |
|---|---|
| **Windows / macOS / Linux — Chrome hoặc Edge** | Bấm nút **Cài ứng dụng** trên thanh trên cùng của Hub (hoặc biểu tượng cài đặt ở cuối thanh địa chỉ) → **Cài đặt**. Gỡ: mở app → menu ⋯ → Gỡ cài đặt. |
| **Android — Chrome** | Nút **Cài ứng dụng** hoặc menu ⋮ → **Cài đặt ứng dụng / Thêm vào màn hình chính**. |
| **iPhone / iPad — Safari** | Nút **Cài ứng dụng** hiện hướng dẫn: Chia sẻ → **Thêm vào MH chính**. |
| **Mac — Safari 17+** | Menu **File → Add to Dock…** (nút trong Hub hiện hướng dẫn). |
| Firefox (máy tính) | Firefox không hỗ trợ cài web app — dùng Chrome / Edge. |

Yêu cầu: Hub chạy qua **HTTPS** (Vercel / tên miền riêng đều đạt; `localhost` cũng được khi phát triển).

## Offline: được gì, không được gì

| | Khi có mạng | Khi mất mạng |
|---|---|---|
| Đăng nhập, Tài liệu API, Công việc, cài đặt, tiến độ theo tài khoản | Bình thường | **Không** — cần máy chủ. Hiện trang “Bạn đang offline”, tự tải lại khi có mạng. |
| File giao diện (JS/CSS) | Lưu trên máy → mở app nhanh hơn | — |
| Mô hình AI (Whisper, Piper, Opus-MT, OCR) | Tải lần đầu, các thư viện tự lưu trên máy | Được giữ lại; ứng dụng đã cài còn xin trình duyệt **lưu lâu dài** để không bị xoá khi ổ đầy |
| Từ điển 365 Word Quest, thumbnail, icon, bài nghe mẫu | Lưu trên máy, cập nhật ở nền | Được giữ lại |

Lý do không lưu trang HTML: trang chứa dữ liệu riêng của người đăng nhập; trên máy dùng chung, người sau không được thấy trang của người trước.

## Kỹ thuật (cho người bảo trì)

| File | Vai trò |
|---|---|
| `src/app/manifest.ts` | Web App Manifest (`/manifest.webmanifest`): tên, màu, icon, phím tắt. |
| `src/app/icon.png`, `src/app/apple-icon.png` | Favicon và icon iOS (Next.js tự thêm thẻ `<link>`). |
| `public/icons/` | Icon PWA: `icon-192.png`, `icon-512.png` (bo góc trong suốt), `maskable-512.png` (Android). Cũng là logo ở thanh bên và trang đăng nhập. |
| `public/sw.js` | Service worker viết tay (không thư viện). |
| `public/offline.html` | Trang khi mất mạng (được lưu sẵn khi cài). |
| `src/components/pwa/` | Đăng ký service worker (chỉ bản production), nút **Cài ứng dụng**, thông báo **có phiên bản mới → Tải lại**. |
| `next.config.ts` | Header cho `/sw.js`: `Cache-Control: no-store`, đúng Content-Type, CSP chặt. |
| `assets/brand/logo-source.png` + `scripts/pwa/build-icons.mjs` | Logo gốc (1536×1024) và script tạo mọi icon từ logo (cắt vuông quanh biểu tượng, bo góc, bản maskable, bản Apple) bằng Edge / Chrome headless: `node scripts/pwa/build-icons.mjs`. Đổi logo = thay file gốc, chỉnh vị trí `LOGO` trong script nếu bố cục khác, chạy lại, tăng `CACHE_VERSION` trong `public/sw.js`. |

Chiến lược cache của `public/sw.js`:

- Trang (điều hướng): **chỉ lấy từ mạng**, mất mạng → `/offline.html`. Không cache HTML, `/api/*`, Server Action (POST), dữ liệu RSC, audio có Range.
- `/_next/static/*` (tên file có hash): **cache-first**.
- `/games/word-quest/dictionary/*`, `/thumbnails/*`, `/icons/*`, `/listen-fill-data/*`: **stale-while-revalidate**, tối đa 400 file.
- Request sang tên miền khác (Hugging Face, jsDelivr…): không can thiệp — thư viện tự cache.

**Cập nhật:** mỗi lần deploy, file giao diện mới có tên mới nên tự được dùng. Khi sửa `public/sw.js`, trình duyệt phát hiện bản mới (kiểm tra mỗi giờ và mỗi lần mở) → Hub hiện “IT Tool Hub có phiên bản mới — **Tải lại**”. Đổi `CACHE_VERSION` trong `sw.js` khi đổi chiến lược cache (cache cũ bị xoá).

**Kiểm tra:** `src/components/pwa/pwa.test.ts` (manifest, icon, phím tắt, service worker không cache trang riêng), `npm run smoke` (manifest / icon / `sw.js` / trang offline tải được khi chưa đăng nhập). Đã kiểm tra trên Edge thật (DevTools Protocol): service worker kích hoạt, manifest không lỗi, **Edge báo “cài được” (không có lỗi installability)**, mất kết nối → hiện trang offline của Hub.
