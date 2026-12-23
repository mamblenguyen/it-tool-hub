# Kế hoạch: bán IT Tool Hub theo gói

> **Đã dừng bán gói (12/2026):** Hub miễn phí toàn bộ công cụ, ai muốn thì ủng hộ tại `/donate`. Số tài khoản và việc mở đăng ký cài ở Quản trị → **Ủng hộ & đăng ký**. Nội dung dưới đây chỉ giữ để tham khảo; bảng dữ liệu đơn hàng, gói vẫn còn trong database.

Trạng thái: **đã viết code** trên nhánh `feat/ban-goi`, chưa deploy.

## Mở bán (làm theo thứ tự, sau khi deploy)

1. Đặt sao lưu ra ngoài server (rclone, xem `docs/DEPLOY-VPS.md`). Bắt buộc trước khi giữ dữ liệu khách.
2. Rà soát nội dung `/terms` và `/privacy` (đang là bản nháp): thông tin người bán, chính sách hoàn tiền.
3. Quản trị → **Gói dịch vụ**: tạo gói (tên, giá tháng/năm, số tài khoản, tool, số ảnh AI mỗi ngày).
4. Quản trị → **Thanh toán & đăng ký**: nhập ngân hàng, quét thử mã QR, rồi bật "Mở đăng ký công khai".
5. Tự đăng ký thử một khách bằng email khác, chuyển khoản số nhỏ, duyệt ở **Đơn hàng**.

## Đã chốt

- Bán cả **Công việc** và **Tài liệu API**, nên phải tách dữ liệu theo từng khách hàng.
- Gói tính theo **tháng / năm**.
- Khách **tự đăng ký**, chuyển khoản (VietQR kèm mã đơn), **admin duyệt tay**.
- Bán trên bản server (`mamblezone.click`). Gói Hobby của Vercel không cho dùng thương mại (cần kiểm tra gói đang dùng).

## Khái niệm

- **Không gian khách hàng (workspace):** mỗi khách mua là một không gian riêng. Mọi tài khoản và dữ liệu thuộc đúng một không gian. Dữ liệu hiện có vào không gian "Nội bộ".
- **Gói:** tên, mô tả, giá tháng, giá năm, danh sách tool, số thành viên tối đa, hạn mức (ví dụ số ảnh AI mỗi ngày).
- **Đơn hàng:** mã đơn, gói, kỳ hạn, số tiền, trạng thái: chờ chuyển khoản → khách báo đã chuyển → đã duyệt / từ chối / hủy.
- **Thuê bao:** gói đang dùng, ngày bắt đầu, ngày hết hạn.

Quyền dùng tool:
- Không gian Nội bộ: giữ cách cấp quyền từng tool như hiện nay.
- Không gian khách: lấy từ gói còn hạn. Chủ không gian có vai trò cao nhất **trong không gian của mình**.
- Super Admin quản trị nền tảng. Trong các tool, Super Admin cũng chỉ thấy dữ liệu không gian Nội bộ, không xem dữ liệu của khách.

## Khu quản trị mới

| Nhóm | Trang |
|---|---|
| Tổng quan | Đơn chờ duyệt, doanh thu tháng, khách sắp hết hạn |
| Kinh doanh | Đơn hàng · Gói dịch vụ · Khách hàng · Thông tin nhận chuyển khoản |
| Người dùng | Tài khoản nội bộ và phân quyền |
| Cấu hình tool | Mỗi tool một trang riêng (thay trang gộp hiện tại) |
| Hệ thống | Nhật ký hoạt động |

Phía khách hàng: trang bảng giá, đăng ký, đơn của tôi (có mã QR), gói đang dùng và gia hạn, quản lý thành viên.

## Các giai đoạn

Mỗi giai đoạn phát hành được riêng. Đăng ký công khai **tắt** cho đến khi xong giai đoạn 2 và 3.

### Giai đoạn 1: sắp xếp lại khu quản trị
Chỉ đổi giao diện và đường dẫn, không đổi database. Rủi ro thấp.

### Giai đoạn 2: tách dữ liệu theo không gian
- Thêm bảng không gian; gắn vào tài khoản, công việc, dự án, lịch sử công việc, không gian tài liệu, media, nhật ký tìm kiếm. Chuyển dữ liệu cũ vào "Nội bộ".
- Lọc theo không gian ở mọi truy vấn, kể cả tìm kiếm viết bằng SQL thuần, dashboard, sitemap, API công khai, tải media.
- Danh sách người (giao việc, thành viên dự án tài liệu) chỉ gồm người cùng không gian.
- Nội dung dùng chung (Bản tin, bài Nghe & điền từ): khách chỉ đọc, chỉ Nội bộ được sửa.
- Rà các tool gọi ra mạng từ máy chủ (Try it, phân tích dự án qua Git URL, AI Image Studio) để khách không chạm được mạng nội bộ hoặc dùng hết hạn mức chung.
- Test tự động: tạo hai khách, kiểm tra khách A không đọc, sửa, xóa hay tìm thấy dữ liệu của khách B. **Đây là điều kiện bắt buộc trước khi mở bán.**

### Giai đoạn 3: gói, đơn hàng, đăng ký
- Bảng gói, đơn hàng, thuê bao; trang quản trị tương ứng.
- Trang bảng giá và đăng ký, có giới hạn tần suất chống tạo tài khoản rác.
- Trang thanh toán với mã VietQR (số tiền và mã đơn điền sẵn).
- Duyệt đơn: kích hoạt hoặc cộng dồn thời hạn; ghi nhật ký.
- Hết hạn: khóa tool trả phí, **giữ nguyên dữ liệu**, cho gia hạn.

### Giai đoạn 4: trước khi nhận khách thật
- Sao lưu database ra ngoài server (bắt buộc khi giữ dữ liệu khách).
- Trang điều khoản sử dụng và chính sách dữ liệu.
- Theo dõi tải: server 1 CPU, 3.8GB RAM, dùng chung với n8n.

## Giới hạn của bản đầu

- Chưa gửi email: không xác minh email, quên mật khẩu thì admin đặt lại.
- Chưa tự xác nhận chuyển khoản (có thể nối SePay / Casso sau).
- Mỗi tài khoản thuộc một không gian.

## Chưa làm

- Người đọc ẩn danh trên trang tài liệu công khai **của khách** chưa tìm kiếm được nội dung trong đó (đọc vẫn bình thường).
- Ảnh tải lên trong Tài liệu được mở bằng đường dẫn khó đoán, không yêu cầu đăng nhập (như trước), để hiện được trên trang công khai.
- Chưa giới hạn dung lượng lưu trữ theo khách.

## Gói miễn phí, dùng thử và tool đời sống

Sau khi deploy:
1. Quản trị → **Gói dịch vụ**: tạo một gói, tick **Gói miễn phí**, chọn tool (gợi ý: Lịch, Bản tin, Nhắc việc, Mã QR nhận tiền, Chia tiền nhóm, Xử lý ảnh).
2. Thêm 5 tool mới (Nhắc việc, Sổ thu chi, Mã QR, Chia tiền, Chụp giấy tờ) vào các gói trả phí.
3. Quản trị → **Thanh toán & đăng ký**: số ngày dùng thử (mặc định 7).

Lưu ý:
- Mỗi số điện thoại được dùng thử một lần (chưa xác minh số, nên không chặn được người cố tình dùng số khác).
- Thông báo đẩy do chính máy chủ VPS gửi (quét mỗi phút). Bản Vercel không gửi được.
- iPhone chỉ nhận thông báo khi đã "Thêm vào màn hình chính" và mở từ biểu tượng đó.
- Máy tính lương, tiền điện: số liệu nằm ở `src/modules/calculators/rules.ts` (cập nhật 12/2026). Sửa khi quy định đổi.
- Trang công khai cho Google: `/tinh/luong`, `/tinh/lai-vay`, `/tinh/tien-dien`.
