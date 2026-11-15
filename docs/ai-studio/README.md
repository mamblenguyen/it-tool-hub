# AI Image Studio

Tool tạo và xử lý ảnh bằng AI của IT Tool Hub (`/ai-image-studio`).

- **Tạo ảnh, Sửa ảnh, Biến thể**: mô hình **FLUX** qua **Cloudflare Workers AI** — API bên ngoài, gói Free 10 000 neurons/ngày (vượt thì báo lỗi, **không tự tính tiền**). Không chạy AI trên máy người dùng.
- **Xoá nền, Phóng to**: mô hình nhỏ mã nguồn mở chạy ngay trên trình duyệt (Cloudflare không có dịch vụ tương ứng), miễn phí.
- **Sửa chữ trên ảnh, Prompt Builder**: không dùng AI (chính xác, tức thì).

| Công cụ | Đường dẫn | Chạy ở đâu |
|---|---|---|
| Tổng quan | `/ai-image-studio` | — |
| Tạo ảnh | `/ai-image-studio/generate` | Cloudflare: FLUX.2 klein 4B / 9B, FLUX.1 schnell |
| Sửa ảnh (theo mô tả, ảnh tham chiếu, tuỳ chọn tô vùng) | `/ai-image-studio/edit` | Cloudflare: FLUX.2 klein |
| Biến thể | `/ai-image-studio/variations` | Cloudflare: FLUX.2 klein |
| Xoá nền | `/ai-image-studio/background` | Trình duyệt: U²-Net (rembg) / MODNet |
| Phóng to ×2 / ×4 | `/ai-image-studio/upscale` | Trình duyệt: Swin2SR |
| Sửa chữ trên ảnh | `/ai-image-studio/text` | Trình duyệt, không AI |
| Prompt Builder | `/ai-image-studio/prompt-builder` | Trình duyệt, không AI |
| Thư viện ảnh | `/ai-image-studio/gallery` | IndexedDB trên máy người dùng |
| Mô hình & dịch vụ | `/ai-image-studio/models` | — |

Mô hình & giấy phép: [MODELS.md](MODELS.md) · Chi phí: [ZERO_COST_AUDIT.md](ZERO_COST_AUDIT.md) · Sự cố: [TROUBLESHOOTING.md](TROUBLESHOOTING.md) · Kiểm thử: [TEST_REPORT.md](TEST_REPORT.md)

## Kết nối Cloudflare Workers AI (một lần, Super Admin)

1. Đăng ký / đăng nhập https://dash.cloudflare.com (gói **Free**).
2. Lấy **Account ID** (32 ký tự hex): trang chủ tài khoản → menu ⋯ cạnh tên tài khoản → *Copy Account ID* (hoặc trang Workers AI).
3. **Manage account → Account API Tokens → Create Token** → mẫu **Workers AI** (quyền *Workers AI – Read* + *Workers AI – Edit*) → *Create Token* → sao chép token (chỉ hiện một lần).
4. Hub → **Quản trị → Cài đặt theo tool → AI Image Studio**: dán *Cloudflare Account ID* và *Cloudflare API token* → **Lưu cài đặt**.
5. Mở **AI Image Studio → Tạo ảnh**: thanh trên cùng hiện "Hôm nay còn N ảnh" là đã kết nối.

Token lưu trong database dưới dạng cài đặt **bí mật** (`ToolSetting.secret`): trang quản trị không bao giờ hiện lại giá trị, để trống khi lưu = giữ nguyên, tick "Xoá giá trị đã lưu" để xoá. Token chỉ dùng ở server (`src/modules/ai-image-studio/cloud.ts`), không bao giờ gửi xuống trình duyệt. Có thể đặt bằng biến môi trường cùng tên (`AI_STUDIO_CF_ACCOUNT_ID`, `AI_STUDIO_CF_API_TOKEN`) trên Vercel.

## Cài đặt do Super Admin nhập tay

| Khoá | Mặc định | Ý nghĩa |
|---|---|---|
| `AI_STUDIO_CF_ACCOUNT_ID` | — | Cloudflare Account ID |
| `AI_STUDIO_CF_API_TOKEN` | — | API token Workers AI (bí mật) |
| `AI_STUDIO_CLOUD_MODEL` | `flux-2-klein-4b` | Mô hình mặc định: `flux-2-klein-4b` (cân bằng, ~90 ảnh/ngày), `flux-2-klein-9b` (chính xác nhất, ~7 ảnh/ngày), `flux-1-schnell` (~170 ảnh/ngày, chỉ tạo mới) |
| `AI_STUDIO_DAILY_LIMIT` | 20 | Số ảnh tối đa mỗi người mỗi ngày (hạn mức Cloudflare dùng chung cả Hub) |
| `AI_STUDIO_DEFAULT_SIZE` | 1024x1024 | Kích thước mặc định |
| `AI_STUDIO_BG_MODEL` | `u2net` | Mô hình xoá nền (`modnet` nhẹ, cho chân dung) |
| `AI_STUDIO_MODEL_HOST` | `https://huggingface.co` | Nơi tải mô hình xoá nền / phóng to |
| `AI_STUDIO_MAX_INPUT_MB` / `_MAX_INPUT_MP` | 25 MB / 16 MP | Giới hạn ảnh tải lên |
| `AI_STUDIO_MAX_OUTPUT_SIDE` | 4096 | Cạnh dài tối đa ảnh phóng to |
| `AI_STUDIO_GALLERY_LIMIT` | 300 | Số ảnh tối đa trong thư viện mỗi người |

## Viết mô tả để ảnh đúng ý

- Không mô hình nào đảm bảo đúng 100%. FLUX bám mô tả tốt nhất khi **mô tả đặc điểm nhìn thấy**: chủ thể, trang phục, màu, chất liệu, bối cảnh, ánh sáng, góc chụp, phong cách.
- Nhân vật có sẵn (anime, game…): tả ngoại hình thay vì chỉ gọi tên (vd. "spiky orange hair, six facial piercings, purple ripple-pattern eyes, black cloak with red clouds"), hoặc dùng **Sửa ảnh** với ảnh tham chiếu.
- Chi tiết quan trọng đặt **đầu câu**. Sai một chi tiết: giữ **seed**, sửa câu mô tả, tạo lại.
- Chữ trong ảnh: ghi trong ngoặc kép, vd. `a banner that says "VĨNH LONG"`. Sửa chữ trên ảnh có sẵn: Sửa ảnh với `Replace the text "TRÀ VINH" with "VĨNH LONG"`, hoặc **Sửa chữ trên ảnh** khi cần chính xác từng pixel.
- Tiếng Anh cho kết quả sát nhất.

## Kiến trúc

```text
Trình duyệt ──POST multipart──▶ /api/ai-image-studio/generate (Next.js, server)
  (prompt, model, kích thước,     ├─ đăng nhập + quyền tool + cùng origin + rate limit 12/phút
   seed, ảnh tham chiếu ≤512px)   ├─ hạn mức mỗi người / ngày (UserToolData key "quota")
                                  └─ Cloudflare REST: /accounts/{id}/ai/run/@cf/black-forest-labs/<model>
                                       FLUX.2: multipart (prompt, width, height, seed, input_image_0..3)
                                       FLUX.1 schnell: JSON (prompt, steps, seed)
                                  ◀── ảnh (base64 → bytes) + X-Seed, X-Quota-Used/Limit
Trình duyệt: xoá nền (U²-Net qua onnxruntime-web, MODNet/Swin2SR qua Transformers.js), sửa chữ (canvas), thư viện (IndexedDB)
```

Mã nguồn: `src/modules/ai-image-studio/` — `cloud.ts` (server: gọi Cloudflare, hạn mức), `config.ts`, `lib/cloud-models.ts`, `engine/cloud-client.ts`, `engine/vision.worker.ts` (xoá nền / phóng to), `lib/text-replace.ts`, `components/*`. Route API: `src/app/api/ai-image-studio/generate/route.ts`.

## Bảo mật & dữ liệu

- API yêu cầu đăng nhập, quyền tool, cùng origin; giới hạn 12 yêu cầu/phút/người và hạn mức ảnh/ngày.
- Ảnh tham chiếu: tối đa 4 ảnh, ≤ 1.5 MB mỗi ảnh, kiểm tra loại thật (magic bytes JPEG/PNG/WebP). Prompt 2–2000 ký tự, kích thước bội số 16.
- **Prompt và ảnh tham chiếu được gửi tới Cloudflare** để xử lý (Cloudflare ghi "Zero data retention" cho các mô hình này). Không gửi nội dung nhạy cảm / dữ liệu cá nhân.
- Ảnh kết quả chỉ trả về người yêu cầu; thư viện ảnh nằm trên trình duyệt của từng người, tách theo tài khoản.
