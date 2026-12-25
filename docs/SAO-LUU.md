# Sao lưu database Neon lên Google Drive

Mỗi ngày khoảng 2 giờ sáng, GitHub Actions ([backup-db.yml](../.github/workflows/backup-db.yml)) xuất toàn bộ database,
mã hóa bằng mật khẩu của bạn, tải vào thư mục `it-tool-hub-backup` trên Google Drive và giữ 30 ngày.

## Cài một lần

### 1. Tạo mã đăng nhập Google của riêng bạn

Tại https://console.cloud.google.com (đăng nhập tài khoản Google sẽ chứa bản sao lưu):

1. Tạo một project mới.
2. **APIs & Services → Library**: tìm **Google Drive API**, bấm **Enable**.
3. **Google Auth platform** (màn hình xin quyền): chọn **External**, điền tên ứng dụng và email.
4. **Audience**: bấm **Publish app**. Để ở chế độ thử (Testing) thì đăng nhập hết hạn sau 7 ngày và sao lưu sẽ dừng.
5. **Clients → Create client**: loại **Desktop app**. Giữ lại **Client ID** và **Client secret**.

Tên mục trên Google có thể khác đôi chút. Xem thêm https://rclone.org/drive/#making-your-own-client-id

### 2. Kết nối rclone với Drive (trên máy bạn)

```powershell
winget install Rclone.Rclone
```

Mở lại terminal rồi chạy `rclone config`:

| Câu hỏi | Trả lời |
|---|---|
| New remote | `n` |
| name | `gdrive` |
| Storage | `drive` |
| client_id, client_secret | dán từ bước 1 |
| scope | chọn **drive.file** |
| service_account_file | Enter (bỏ trống) |
| Edit advanced config | `n` |
| Use web browser | `y`, đăng nhập Google và đồng ý (cảnh báo "chưa xác minh" là bình thường với ứng dụng của chính bạn) |
| Shared Drive | `n` |

### 3. Đưa cấu hình lên GitHub

```powershell
cd E:\LapTrinh\Web\IT-Tool-Hub
node scripts/setup-backup.mjs
```

Lệnh sẽ hỏi chuỗi kết nối Neon (Vercel → Storage → database → `.env.local` → **Show secret** → `DATABASE_URL_UNPOOLED`)
và mật khẩu mã hóa. **Lưu mật khẩu này vào trình quản lý mật khẩu: mất nó thì không mở được bản sao lưu nào.**

### 4. Chạy thử

```powershell
gh workflow run backup-db.yml
gh run watch
```

Thành công thì trên Drive có file `hub-<ngày>-<giờ>.dump.gpg`. Lịch hằng ngày chỉ chạy khi file workflow đã có trên nhánh `main`.

## Khôi phục

Cần `gpg` (có sẵn trong Git Bash) và `pg_restore` bản 18 trở lên (PostgreSQL command line tools).

```bash
gpg --output hub.dump --decrypt hub-YYYYMMDD-HHMMSS.dump.gpg
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="CHUOI_KET_NOI_TRUC_TIEP" hub.dump
rm hub.dump
```

Lệnh khôi phục **ghi đè** dữ liệu đang có. Muốn xem thử trước, khôi phục vào một branch mới trên Neon.

## Lưu ý

- Sao lưu lỗi thì GitHub gửi email cho bạn.
- Repo công khai không có hoạt động trong 60 ngày thì GitHub **tắt lịch chạy**. Nhận email báo thì vào tab **Actions** bấm **Enable**.
- Đổi mật khẩu database trên Neon, hoặc thu hồi quyền của ứng dụng trong tài khoản Google, thì chạy lại bước 3.
- Tắt sao lưu: `gh variable set BACKUP_ENABLED --body 0`.
