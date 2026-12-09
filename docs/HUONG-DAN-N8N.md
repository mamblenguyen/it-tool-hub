# Cài hai tự động hóa trên n8n (sau khi đã deploy)

n8n của bạn: `https://n8n.mamblezone.click`. Trang quản trị Hub: `https://mamblezone.click/admin/automation`.

## Bước 0. Thay n8n cũ bằng n8n mới

Tạo bản ghi A `n8n.mamblezone.click` trỏ về server, chép `deploy/n8n/chuyen-n8n.sh` lên server rồi chạy
`bash chuyen-n8n.sh n8n.mamblezone.click`. n8n cũ bị tắt (dữ liệu được giữ trong volume cũ và `~/n8n-cu/`).

## Bước 1. Tạo khóa API và hai credential dùng chung

1. Hub → Quản trị → **Nội dung & tự động → Tự động hóa (n8n)** → bấm **Tạo khóa API**. Chép dòng `Bearer hub_...` (chỉ hiện một lần).
2. n8n → **Credentials → Add credential → Header Auth**:
   - Tên: `Hub API` · Name: `Authorization` · Value: dòng `Bearer hub_...`
3. Thêm một **Header Auth** nữa:
   - Tên: `Gemini API` · Name: `x-goog-api-key` · Value: API key Gemini (Google AI Studio).

## Bước 2. Sao lưu database mỗi 12 giờ

1. Google Drive: tạo thư mục riêng tư, ví dụ `Sao lưu Hub`. Chép link thư mục.
2. Hub: tải `sao-luu.json`. n8n: **Add workflow → ⋯ → Import from File**.
3. Mở từng nút:
   - **Lấy bản sao database** và **Báo Hub đã xong**: chọn credential `Hub API`.
   - **Tải lên Google Drive**: chọn (hoặc tạo) credential Google Drive; ô thư mục dán link ở bước 1.
4. Bấm **Execute workflow**.

Kết quả đúng: cả ba nút màu xanh; trong Drive có file `hub-YYYYMMDD-HHMMSS.dump`; trang Tự động hóa của Hub hiện khung xanh "Sao lưu lên Drive gần nhất".

5. Bật **Active** (góc trên bên phải).

Khôi phục khi cần: tải file `.dump` từ Drive, chép lên server rồi chạy
`sudo -u deploy /opt/it-tool-hub/bin/restore.sh <file>` (xem `docs/DEPLOY-VPS.md`).

n8n không tự xóa bản cũ trong Drive. Mỗi ngày thêm 2 file; thỉnh thoảng xóa bớt.

## Bước 3. Viết bài từ Google Sheet

1. Hub: tải `lich-dang-bai.xlsx`, tải lên Google Drive, mở và chọn **Tệp → Lưu dưới dạng Google Trang tính**. Chép link của Google Trang tính vừa tạo.
2. Hub: tải `viet-bai.json`, import vào n8n.
3. Mở từng nút:
   - **Hỏi Hub cần làm gì**, **Lưu bản nháp**: credential `Hub API`.
   - **Gemini viết**: credential `Gemini API`.
   - **Đọc sheet**, **Ghi bản nháp**, **Ghi kết quả**: chọn credential Google Sheets, dán link sheet. Tab giữ nguyên `LỊCH ĐĂNG`.
4. Bấm **Execute workflow** (sheet mẫu đã có sẵn một chủ đề).

Kết quả đúng: sau 1–2 phút dòng đó có Trạng thái **Chờ duyệt**, đủ Tiêu đề, Mô tả SEO, Nội dung, Ảnh bìa.

5. Đọc kỹ, sửa nếu cần, đổi Trạng thái thành **Đã duyệt**, chạy lại (hoặc chờ 15 phút). Cột **Link bài** là địa chỉ công khai.
6. Bật **Active**.

## Bước 4. Để Google tìm thấy

1. Vào Google Search Console, thêm `mamblezone.click`, xác minh quyền sở hữu tên miền.
2. Mục **Sitemaps**: gửi `https://mamblezone.click/sitemap.xml`.

Google lập chỉ mục sau vài ngày đến vài tuần; thứ hạng không được bảo đảm.

## Hệ thống tự kiểm tra gì, và không kiểm tra gì

- AI chỉ được cấp thông tin lấy từ Hub (gói, giá, mô tả tool) và những gì bạn ghi trong sheet.
- **Số tiền** trong bài không khớp bảng giá (hoặc không có trong Chủ đề / Yêu cầu thêm) thì **không đăng được**.
- Điểm SEO chưa đạt (độ dài tiêu đề, mô tả, từ khóa, mục con, số từ) được ghi ở cột Ghi chú hệ thống.
- Hệ thống **không** kiểm được các câu mô tả sai bằng lời. Luôn đọc bài trước khi chọn "Đã duyệt".

## Sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Nút gọi Hub báo 401 | Sai khóa. Tạo khóa mới và cập nhật credential `Hub API`. |
| Nút sao lưu báo 404 | n8n phải gọi `http://172.18.0.1:3000`, không gọi qua tên miền. |
| Nút gọi Hub báo timeout | Trên server: `sudo ufw status \| grep 3000` phải có dòng cho `172.18.0.0/16`. |
| Gemini báo model không tồn tại | Đổi tên mô hình ở trang Tự động hóa của Hub. |
| Cột Trạng thái hiện "Lỗi" | Lý do ghi ở cột Ghi chú hệ thống. |
