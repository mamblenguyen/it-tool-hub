# Báo cáo kiểm thử — AI Image Studio (bản dùng Cloudflare Workers AI)

Ngày 14/11/2026. Máy: Windows 11, GTX 1660 SUPER 6 GB, Edge 157 headless (DevTools Protocol), `next dev` + PostgreSQL local.

## Tự động (Vitest)

- `src/modules/ai-image-studio/lib/lib.test.ts`: danh mục mô hình Cloudflare (id, sửa ảnh, số ảnh tham chiếu), kích thước bội số 16, ước lượng neurons / ảnh mỗi ngày theo bảng giá; chia mảnh phóng to; nhận diện file ảnh (magic bytes, từ chối SVG); trộn / làm mềm mask; preset & Prompt Builder; nhận biết yêu cầu sửa chữ; Sửa chữ trên ảnh (đoán màu, xoá chữ bằng nội suy viền, co cỡ chữ).
- `src/core/tools/registry.test.ts`: đăng ký tool, 10 trang con, các cài đặt Cloudflare; **mọi cài đặt dạng TOKEN/KEY/SECRET phải là bí mật**.

## API `/api/ai-image-studio/generate` (server thật)

| Trường hợp | Kết quả |
|---|---|
| Chưa cấu hình Cloudflare | ✓ 400 "Chưa cấu hình Cloudflare Workers AI…" |
| Không đăng nhập | ✓ 401 |
| Request từ origin khác | ✓ 403 |
| Prompt quá ngắn | ✓ 422 |
| Token **giả** — FLUX.2 klein (multipart) | ✓ Request tới Cloudflare, bị từ chối → 403 "API token Cloudflare sai hoặc thiếu quyền Workers AI" |
| Token **giả** — FLUX.1 schnell (JSON) | ✓ như trên |
| HTML trang Cài đặt tool / trang Tạo ảnh chứa token? | ✓ Không (0 lần); ô token kiểu mật khẩu, hiện "đã lưu ở đây (ẩn)" |
| Giao diện Tạo ảnh khi đã cấu hình | ✓ hiện "Hôm nay còn 20/20 ảnh", ước tính ảnh/ngày theo mô hình |

## Gọi thật Cloudflare Workers AI (token của Super Admin, 14/11/2026)

| Kịch bản | Kết quả |
|---|---|
| FLUX.2 klein 4B, tạo ảnh 1024×768 ("corgi astronaut… rocket… nebula") | ✓ JPEG 1024×768, 11.9 giây; đủ mọi chi tiết mô tả |
| FLUX.1 schnell, tạo ảnh | ✓ JPEG 1024×1024, 1.5 giây |
| FLUX.2 klein 4B, **sửa ảnh** với ảnh tham chiếu 512 px ("đổi nền thành bãi biển, giữ nguyên chó và tên lửa") | ✓ 5.0 giây; chủ thể giữ gần như y hệt, nền đổi đúng |
| FLUX.2 klein 4B, **đổi chữ** "TRÀ VINH" → "VĨNH LONG" trên banner | ⚠ 4.0 giây; đổi đúng chữ, font, màu, vị trí nhưng **mất dấu ngã** ("VINH LONG") và làm méo nhẹ dòng chữ nhỏ → chữ tiếng Việt có dấu nên dùng **Sửa chữ trên ảnh** |
| Giao diện Tạo ảnh trên trình duyệt | ✓ ảnh hiện sau 11.9 giây, "Hôm nay còn 15/20 ảnh" cập nhật đúng |
| Bộ đếm hạn mức | ✓ tăng 1 mỗi ảnh thành công; lượt lỗi không bị tính |

### Lỗi phát hiện khi gọi thật và đã sửa

1. **FLUX.1 schnell không nhận `seed`** ("Additional or unevaluated properties '/seed' not allowed") dù ví dụ trong tài liệu có dùng → bỏ seed với mô hình này.
2. **Bộ lọc an toàn của Cloudflare** chặn một số ảnh ("Your output has been flagged") — vd. mô tả có khuyên trên mặt, phong cách u tối → thông báo tiếng Việt rõ ràng, gợi ý đổi mô tả / seed; không tính vào hạn mức.

Định dạng FLUX.2 (multipart `prompt`, `width`, `height`, `seed`, `input_image_0..3`) và phản hồi JSON `result.image` (base64 JPEG) đã được xác nhận bằng các lần gọi trên.

## Các công cụ chạy trên trình duyệt (đã kiểm thử thật trước đó, không đổi)

| Kịch bản | Kết quả |
|---|---|
| Xoá nền U²-Net 512×512 | ✓ GPU 1.6 giây, chủ thể tách sạch |
| Phóng to ×2 Swin2SR 512 → 1024 | ✓ GPU 36.6 giây |
| Sửa chữ "TRÀ VINH" → "VĨNH LONG" trên banner | ✓ màu chữ tự lấy đúng, 0 / 624 410 điểm ảnh ngoài khung bị đổi |
| Thư viện ảnh, lịch sử tác vụ | ✓ |
