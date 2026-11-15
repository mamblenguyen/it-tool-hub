# Xử lý sự cố — AI Image Studio

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| "Chưa kết nối dịch vụ tạo ảnh" | Chưa nhập Cloudflare Account ID / API token | Super Admin làm theo README → *Kết nối Cloudflare Workers AI* |
| "API token Cloudflare sai hoặc thiếu quyền Workers AI" | Token sai, hết hạn, thiếu quyền; Account ID sai | Tạo lại token bằng mẫu **Workers AI**; kiểm tra Account ID 32 ký tự hex của đúng tài khoản tạo token |
| "Đã hết hạn mức miễn phí hôm nay của Cloudflare" | Cả Hub đã dùng hết 10 000 neurons hôm nay | Chờ 7 giờ sáng (giờ VN); chọn FLUX.1 schnell hoặc kích thước 512 px để tiết kiệm; giảm "Số ảnh tối đa mỗi người mỗi ngày" |
| "Bạn đã dùng hết N ảnh hôm nay" | Hạn mức mỗi người do Super Admin đặt | Chờ sang ngày (7 giờ sáng) hoặc Super Admin tăng `AI_STUDIO_DAILY_LIMIT` |
| "Cloudflare không tìm thấy mô hình này" | Cloudflare đổi tên / ngừng mô hình | Super Admin chọn mô hình khác ở Cài đặt tool |
| "Cloudflare phản hồi quá lâu" | Dịch vụ quá tải / mạng chậm | Thử lại; chọn FLUX.2 klein 4B hoặc ảnh nhỏ hơn |
| Ảnh không đúng mô tả | Mô tả chung chung / gọi tên thay vì tả đặc điểm | Xem README → *Viết mô tả để ảnh đúng ý*; thử FLUX.2 klein 9B (chính xác nhất); giữ seed và sửa từng chi tiết |
| Nhân vật nổi tiếng không giống | Mô hình không nhớ chính xác mọi nhân vật | Tả ngoại hình chi tiết; hoặc **Sửa ảnh** với ảnh tham chiếu của nhân vật (thêm tối đa 3 ảnh phụ) |
| Sửa ảnh thay đổi cả phần không muốn | Mô tả không nói rõ phần giữ nguyên | Thêm "keep everything else unchanged"; hoặc bật **Chỉ áp dụng vào vùng đã tô** |
| Đổi chữ trên banner chưa đúng font / có lỗi | Mô hình vẽ lại chữ | Ghi chữ trong ngoặc kép; hoặc dùng **Sửa chữ trên ảnh** (chính xác từng pixel) |
| Ảnh sửa nhỏ / mờ | Ảnh tham chiếu bị thu về 512 px (giới hạn dịch vụ), kết quả 1024 px | Dùng **Phóng to** sau khi sửa |
| Xoá nền / Phóng to chậm | Máy không có WebGPU → chạy CPU | Bình thường; dùng ảnh nhỏ hơn |
| Xoá nền / Phóng to báo lỗi WebGPU | Giới hạn của card đồ hoạ | Studio tự chạy lại bằng CPU |
| Sửa chữ: chữ cũ còn sót mép / nền loang | Khung khoanh hụt / nền nhiều hoạ tiết | Kéo góc để nới khung; chọn "Phủ màu tuỳ chọn" hoặc thêm viền chữ |
| Thư viện trống trên máy khác | Thư viện lưu theo trình duyệt | Tải ảnh về; prompt yêu thích thì đồng bộ theo tài khoản |
