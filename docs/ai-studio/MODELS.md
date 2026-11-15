# Mô hình của AI Image Studio

Kiểm tra ngày 14/11/2026.

## Tạo / sửa ảnh — Cloudflare Workers AI (API bên ngoài)

Gói Free: **10 000 neurons/ngày** cho cả tài khoản, đặt lại 00:00 UTC (7 giờ sáng VN). Vượt hạn mức: yêu cầu bị từ chối; chỉ trả phí nếu tự nâng cấp lên Workers Paid ($5/tháng). Nguồn: https://developers.cloudflare.com/workers-ai/platform/pricing/

| Mô hình | Model id | Neurons (bảng giá) | ≈ ảnh 1024 px / ngày miễn phí | Dùng cho |
|---|---|---|---|---|
| **FLUX.2 klein 4B** (mặc định) | `@cf/black-forest-labs/flux-2-klein-4b` | 26.05 / tile 512² ra + 5.37 / tile vào | ~90 | Tạo + sửa ảnh, tối đa 4 ảnh tham chiếu |
| **FLUX.2 klein 9B** | `@cf/black-forest-labs/flux-2-klein-9b` | 1363.64 / MP đầu + 181.82 / MP thêm | ~7 | Chính xác nhất |
| **FLUX.1 schnell** | `@cf/black-forest-labs/flux-1-schnell` | 4.8 / tile + 9.6 / bước | ~170 | Chỉ tạo mới, 1024×1024 |

Giấy phép: điều khoản Black Forest Labs áp dụng qua Cloudflare (FLUX.1 schnell: Apache-2.0). Đã cân nhắc nhưng không dùng: FLUX.2 dev (≈ 3 750 neurons/ảnh → ~2 ảnh/ngày), Leonardo Phoenix / Lucid Origin (~3–4 ảnh/ngày), SDXL-Lightning / SD 1.5 inpainting (beta, Cloudflare ngừng 20/11/2026).

Định dạng gọi API (FLUX.2) theo công bố của Cloudflare: `multipart/form-data` với `prompt`, `width`, `height`, `seed`, `input_image_0..3` (mỗi ảnh ≤ 512×512); kết quả JSON `result.image` (base64). Đã xác nhận bằng lần gọi thật 14/11/2026 (xem TEST_REPORT.md). FLUX.1 schnell chỉ nhận `prompt`, `steps` (không nhận `seed`). Cloudflare có bộ lọc an toàn trên ảnh đầu ra.

### Đã thử và loại bỏ

| Dịch vụ / mô hình | Lý do |
|---|---|
| Pollinations.ai (không key) | 11/2026: chỉ còn mô hình "sana" yếu, đóng logo lên ảnh, 1 ảnh / 45 giây / IP; FLUX phải mua "Pollen" |
| SD-Turbo chạy trên trình duyệt (bản trước) | Hiểu prompt kém, sai chi tiết; cần tải 2.6 GB và card đồ hoạ |

## Chạy trên trình duyệt (xoá nền, phóng to) — tải miễn phí từ Hugging Face

| Mô hình | Dùng cho | Dung lượng | Giấy phép | Nguồn |
|---|---|---|---|---|
| **U²-Net** (mặc định của rembg) | Xoá nền (mặc định) | 176 MB | Apache-2.0 | [BritishWerewolf/U-2-Net](https://huggingface.co/BritishWerewolf/U-2-Net) · gốc [xuebinqin/U-2-Net](https://github.com/xuebinqin/U-2-Net) |
| **MODNet** | Xoá nền chân dung (nhẹ) | 26 MB | Apache-2.0 | [Xenova/modnet](https://huggingface.co/Xenova/modnet) |
| **Swin2SR ×2** classical | Phóng to ×2 | 54 MB | Apache-2.0 | [Xenova/swin2SR-classical-sr-x2-64](https://huggingface.co/Xenova/swin2SR-classical-sr-x2-64) |
| **Swin2SR ×4** real-world | Phóng to ×4, ×2 khử nhiễu | 53 MB | Apache-2.0 | [Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr](https://huggingface.co/Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr) |

Đã thử và loại: BiRefNet Lite (lỗi giới hạn WebGPU "17 storage buffers, max 16" trên GTX 1660 SUPER, hết bộ nhớ trên CPU); BRIA RMBG (giấy phép phi thương mại); ISNet (AGPL-3.0).

Thư viện: `onnxruntime-web` 1.31.1 (MIT), `@huggingface/transformers` 4.3.1 (Apache-2.0) — đã có sẵn trong dự án. Font chữ (Sửa chữ trên ảnh): Google Fonts (Be Vietnam Pro, Montserrat, Roboto, Noto Sans, Oswald — SIL OFL).
