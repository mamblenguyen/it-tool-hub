# Zero-cost audit — AI Image Studio

Kiểm tra ngày 14/11/2026.

| Mục | Kết quả |
|---|---|
| Dịch vụ AI bên ngoài | **Cloudflare Workers AI, gói Free**: 10 000 neurons/ngày. Khi vượt, Cloudflare từ chối yêu cầu ("further operations will fail with an error") — không tính tiền trừ khi chính bạn nâng cấp lên Workers Paid. Hub không có chức năng nâng cấp / thanh toán nào |
| Kiểm soát dùng quá mức | Hạn mức ảnh / người / ngày (`AI_STUDIO_DAILY_LIMIT`, mặc định 20) + rate limit 12 yêu cầu / phút / người; hết hạn mức Cloudflare thì báo "đã hết hạn mức hôm nay" |
| API key trả phí khác (OpenAI, Gemini, Replicate, Pollinations Pollen…) | **Không dùng** |
| Máy chủ GPU / tunnel / worker riêng | **Không có** |
| Lưu trữ | Thư viện ảnh: IndexedDB trên trình duyệt người dùng. Database Hub chỉ lưu prompt yêu thích + bộ đếm hạn mức (bảng sẵn có) |
| Xoá nền / phóng to | Chạy trên trình duyệt, mô hình tải miễn phí từ Hugging Face |
| Hosting | Vercel Hobby hiện có; mỗi lần tạo ảnh là 1 request serverless ngắn (≤ 60 giây) — trong hạn mức miễn phí của Vercel |

## Chi phí / rủi ro còn lại

- Cloudflare có thể đổi chính sách gói Free hoặc giá neurons trong tương lai — kiểm tra bảng giá khi cần; Hub sẽ báo lỗi (không tự trả tiền).
- Việc đăng ký Cloudflare có thể yêu cầu email xác minh; chưa xác nhận có cần thẻ tín dụng hay không — **không nhập thẻ / không nâng cấp gói Paid** nếu muốn chắc chắn không phát sinh phí.
- Prompt và ảnh tham chiếu được gửi tới Cloudflare để xử lý.
- Băng thông người dùng: tải mô hình xoá nền / phóng to (~0.3 GB) một lần.
