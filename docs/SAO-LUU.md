# Sao lưu database lên Google Drive

## Cách dùng: trang Quản trị → Sao lưu

Đăng nhập tài khoản Super Admin, mở `/admin/backup` và làm ba bước ghi trên trang:

1. Tạo ứng dụng Google: bật **Google Drive API**, bấm **Publish app**, tạo OAuth client loại **Web application**
   và thêm đúng **Authorized redirect URI** mà trang hiển thị.
2. Nhập Client ID, Client secret và mật khẩu mã hóa (từ 12 ký tự). **Lưu mật khẩu này vào trình quản lý mật khẩu:
   mất nó thì không mở được bản sao lưu nào.**
3. Bấm **Kết nối Google Drive**, rồi **Sao lưu ngay** để thử.

Sau đó Vercel Cron tự sao lưu mỗi đêm khoảng 2 giờ (gói Hobby có thể trễ trong vòng một giờ) vào thư mục
`it-tool-hub-backup`, giữ 30 ngày (bản cũ hơn vào thùng rác Drive). Lỗi hiện ngay trên trang này.

- Địa chỉ trang đổi (tên miền mới) thì thêm redirect URI mới ở Google.
- Đổi chuỗi kết nối database thì phải nhập lại Client secret, mật khẩu và kết nối lại Drive. Đặt biến môi trường
  `SETTINGS_KEY` (chuỗi ngẫu nhiên dài) trước khi cài đặt nếu muốn tránh việc này.
- Máy chủ tự quản (VPS) không có lịch tự chạy cho tính năng này, chỉ có nút **Sao lưu ngay**.

## Khôi phục

Tải file `hub-<ngày>-<giờ>.hubbk` từ Drive. Chuẩn bị database đích đã có cấu trúc bảng, rồi nạp dữ liệu:

```powershell
$env:DATABASE_URL = "CHUOI_KET_NOI_DICH"; npx prisma migrate deploy
npx tsx scripts/restore-backup.ts hub-YYYYMMDD-HHMMSS.hubbk
```

Lệnh khôi phục **xóa toàn bộ dữ liệu** ở database đích trước khi nạp. Muốn xem thử, khôi phục vào một branch mới
trên Neon. Phiên đăng nhập và cấu hình sao lưu không nằm trong bản sao lưu.

## Đăng nhập 2 lớp và khôi phục

Khóa đăng nhập 2 lớp được mã hóa bằng chuỗi kết nối database (hoặc `SETTINGS_KEY`). Khôi phục sang database có chuỗi
khác thì mã 6 số không còn khớp: đăng nhập bằng **mã dự phòng**, tắt rồi bật lại. Hết mã dự phòng thì chạy trên máy:

```powershell
$env:DATABASE_URL = "CHUOI_KET_NOI"; npx tsx scripts/disable-2fa.ts email@cua.ban
```

## Cách khác: GitHub Actions

[backup-db.yml](../.github/workflows/backup-db.yml) dùng `pg_dump` và chỉ chạy khi biến `BACKUP_ENABLED` bằng `1`
(cài bằng `node scripts/setup-backup.mjs`, cần rclone đã đăng nhập remote `gdrive`). Dùng trang Quản trị thì không
cần cài phần này.
