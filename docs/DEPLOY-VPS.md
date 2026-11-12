# Triển khai IT Tool Hub lên VPS riêng (app + PostgreSQL cùng một máy)

Dành cho VPS Ubuntu 22.04 / 24.04, tối thiểu **2 vCPU · 4GB RAM · 30GB SSD**. Sau khi cài đặt xong, **mỗi lần push lên `main` và CI xanh, website tự cập nhật**, không tắt trang khi deploy, và tự quay lại bản cũ nếu bản mới lỗi.

```
git push main ─▶ GitHub Actions "CI" (lint · test · build) ──xanh──▶ "Deploy VPS":
                   build standalone → đóng gói .tar.gz (~85MB) → scp lên VPS → deploy.sh:
                   backup DB → prisma migrate deploy → đổi bản chạy → health check → (lỗi thì quay lại bản cũ)

Internet ──443──▶ Caddy (HTTPS tự động) ──▶ 127.0.0.1:3000 Node.js (systemd) ──▶ 127.0.0.1:5432 PostgreSQL 17
```

VPS **không bao giờ chạy `next build`** (bước tốn RAM nhất), nên 4GB RAM là dư.

## Bộ file

| File | Vai trò |
|---|---|
| `deploy/vps/setup-server.sh` | Cài đặt máy chủ **một lần**: swap, tường lửa, fail2ban, cập nhật bảo mật tự động, Node.js 22, PostgreSQL 17, Caddy, dịch vụ systemd, backup hằng ngày |
| `deploy/vps/deploy.sh` | Cài một bản phát hành (GitHub Actions gọi), hoặc `--rollback` |
| `deploy/vps/backup.sh` / `restore.sh` | Sao lưu / khôi phục database |
| `deploy/vps/it-tool-hub.service` | Dịch vụ systemd (chạy bằng user `hub`, chỉ nghe 127.0.0.1) |
| `deploy/vps/Caddyfile.template` | HTTPS + reverse proxy |
| `deploy/vps/postgresql-hub.conf` | Tinh chỉnh PostgreSQL cho 4GB RAM |
| `.github/workflows/deploy-vps.yml` | Build + deploy tự động |
| `scripts/package-vps.mjs` | Đóng gói bản phát hành (`npm run package:vps`) |

Trên máy chủ:

```
/opt/it-tool-hub/
├── current -> releases/20261112-0930-a1b2c3d   bản đang chạy
├── releases/                                    5 bản gần nhất (để quay lại)
├── shared/.env                                  DATABASE_URL, SITE_URL... (chmod 640)
├── shared/next-cache/                           cache ảnh của Next.js
├── backups/                                     bản sao database
└── bin/deploy.sh, backup.sh, restore.sh
```

## Bước 1. Chuẩn bị

1. **Tên miền** (bắt buộc): cookie đăng nhập chỉ gửi qua **HTTPS**, truy cập bằng `http://IP` sẽ đăng nhập xong bị đẩy lại `/login`. Tạo bản ghi DNS **A**: `hub.congty.vn → IP của VPS`.
2. Trên máy bạn, tạo SSH key nếu chưa có và đưa lên VPS để đăng nhập không cần mật khẩu:
   ```bash
   ssh-keygen -t ed25519                 # Enter liên tục nếu đã có thì bỏ qua
   ssh-copy-id root@IP_VPS               # Windows không có lệnh này: dán nội dung ~/.ssh/id_ed25519.pub vào /root/.ssh/authorized_keys
   ```

## Bước 2. Cài đặt máy chủ (một lần, ~5–10 phút)

Từ thư mục dự án trên máy bạn:

```bash
scp -r deploy/vps root@IP_VPS:/root/hub-setup
ssh root@IP_VPS "bash /root/hub-setup/setup-server.sh hub.congty.vn it@congty.vn --harden-ssh"
```

- `it@congty.vn`: email nhận thông báo chứng chỉ HTTPS (không bắt buộc).
- `--harden-ssh`: tắt đăng nhập SSH bằng mật khẩu (chỉ bật khi đã có SSH key, script tự kiểm tra để không khóa bạn ra ngoài).
- Chạy lại script nhiều lần không sao: database, mật khẩu và `.env` được giữ nguyên.

Cuối cùng script in ra **known hosts** của máy chủ, dùng ở Bước 3.

## Bước 3. Kết nối GitHub Actions

1. Tạo **một cặp key riêng cho việc deploy** (không dùng key cá nhân):
   ```bash
   ssh-keygen -t ed25519 -f hub_deploy -N "" -C "github-actions-deploy"
   ```
2. Đưa public key lên VPS:
   ```bash
   ssh root@IP_VPS "cat >> /home/deploy/.ssh/authorized_keys" < hub_deploy.pub
   ```
3. Lấy known hosts (dấu vân tay máy chủ, chống giả mạo):
   ```bash
   ssh-keyscan IP_VPS          # hoặc ssh-keyscan hub.congty.vn nếu VPS_HOST là tên miền
   ```
4. GitHub → repo → **Settings → Secrets and variables → Actions**:

   | Loại | Tên | Giá trị |
   |---|---|---|
   | Variable | `VPS_HOST` | IP hoặc tên miền VPS |
   | Variable | `VPS_USER` | `deploy` (mặc định, có thể bỏ qua) |
   | Variable | `VPS_PORT` | `22` (mặc định, có thể bỏ qua) |
   | Secret | `VPS_SSH_KEY` | toàn bộ nội dung file `hub_deploy` (private key) |
   | Secret | `VPS_KNOWN_HOSTS` | kết quả lệnh `ssh-keyscan` ở bước 3 |

5. Xóa file `hub_deploy` trên máy sau khi đã dán vào GitHub.
6. **Actions → Deploy VPS → Run workflow**. Lần đầu mất ~5 phút. Kết thúc có dòng `✓ ... đang chạy`.
7. Mở `https://hub.congty.vn/api/health` → `{"status":"ok"}`.

Từ đó, mỗi lần push lên `main`: CI chạy trước, xanh thì "Deploy VPS" tự chạy. Workflow không làm gì nếu chưa đặt `VPS_HOST`.

## Bước 4. Tạo Super Admin

Database chỉ nghe trong máy chủ, nên dùng **đường hầm SSH** từ máy bạn (không mở cổng 5432 ra Internet):

```bash
# Cửa sổ 1: lấy mật khẩu database, rồi mở đường hầm (giữ cửa sổ này mở)
ssh root@IP_VPS "grep DATABASE_URL /opt/it-tool-hub/shared/.env"
ssh -N -L 15432:127.0.0.1:5432 root@IP_VPS

# Cửa sổ 2: trong thư mục dự án (đổi MẬT_KHẨU theo dòng vừa lấy, cổng là 15432)
DATABASE_URL="postgresql://hub:MẬT_KHẨU@127.0.0.1:15432/it_tool_hub" npm run admin:create
```

PowerShell: `$env:DATABASE_URL = "postgresql://hub:MẬT_KHẨU@127.0.0.1:15432/it_tool_hub"; npm run admin:create; Remove-Item Env:DATABASE_URL`

Đường hầm này cũng dùng được cho DBeaver/pgAdmin (host `127.0.0.1`, cổng `15432`).

## Bước 5. Sao lưu ra ngoài VPS (bắt buộc)

Backup tự chạy lúc **02:30 mỗi ngày** và **trước mỗi lần deploy**, nhưng nằm trên chính VPS: mất VPS là mất cả backup. Đẩy bản sao ra ngoài bằng `rclone` (Google Drive, OneDrive, S3...):

```bash
ssh root@IP_VPS
apt install -y rclone
sudo -u deploy rclone config          # tạo remote, ví dụ tên "gdrive"
nano /opt/it-tool-hub/shared/.env     # đặt BACKUP_RCLONE_REMOTE="gdrive:hub-backups"
sudo -u deploy /opt/it-tool-hub/bin/backup.sh manual   # thử: phải có dòng "Đã đẩy lên gdrive:hub-backups"
```

Bản sao trên máy giữ `BACKUP_KEEP_DAYS` ngày (mặc định 7), trên remote 30 ngày. Nên bật thêm **snapshot/backup của nhà cung cấp VPS** nếu có.

**Khôi phục:**
```bash
ssh root@IP_VPS
ls -lt /opt/it-tool-hub/backups
sudo -u deploy /opt/it-tool-hub/bin/restore.sh /opt/it-tool-hub/backups/hub-daily-20261112-023000.dump
```

## Chuyển dữ liệu từ Neon (Vercel) sang VPS

Nếu Hub đang chạy trên Vercel và đã có dữ liệu thật, làm **sau Bước 3** (bảng đã được tạo), trước khi mọi người dùng bản VPS:

```bash
# 1. Xuất từ Neon (chuỗi kết nối trực tiếp, không phải pooler)
pg_dump --format=custom --no-owner --dbname="postgresql://...neon.tech/neondb?sslmode=require" --file=neon.dump
# 2. Đưa lên VPS và khôi phục
scp neon.dump root@IP_VPS:/tmp/ && ssh root@IP_VPS "chown deploy /tmp/neon.dump"
ssh -t root@IP_VPS "sudo -u deploy /opt/it-tool-hub/bin/restore.sh /tmp/neon.dump"
```

Cần `pg_dump` bản 17 trên máy bạn (hoặc chạy bước 1 ngay trên VPS: `sudo -u deploy pg_dump ...`, VPS đã có sẵn). Sau đó ngắt kết nối Git của project Vercel (Settings → Git → Disconnect) để Vercel không còn deploy song song.

## Vận hành hằng ngày

| Việc | Lệnh (sau khi `ssh root@IP_VPS`) |
|---|---|
| Trạng thái app | `systemctl status it-tool-hub` |
| Xem log app | `journalctl -u it-tool-hub -f` |
| Khởi động lại | `systemctl restart it-tool-hub` |
| Quay lại bản trước | `sudo -u deploy /opt/it-tool-hub/bin/deploy.sh --rollback` |
| Bản đang chạy | `cat /opt/it-tool-hub/current/RELEASE` |
| Sửa biến môi trường | `nano /opt/it-tool-hub/shared/.env` rồi `systemctl restart it-tool-hub` |
| Log truy cập / HTTPS | `tail -f /var/log/caddy/hub-access.log`, `journalctl -u caddy` |
| Dung lượng đĩa / RAM | `df -h`, `free -h` |
| Backup thủ công | `sudo -u deploy /opt/it-tool-hub/bin/backup.sh manual` |

**Cập nhật hệ điều hành:** bản vá bảo mật tự cài. Thỉnh thoảng `apt update && apt upgrade`, và `reboot` khi có thông báo `*** System restart required ***` (app và database tự chạy lại).

## Bảo mật: những điều không được làm

- **Không mở cổng 3000 hoặc 5432** ra Internet, không chạy app không qua Caddy. Giới hạn đăng nhập sai dựa vào IP thật do Caddy ghi vào `X-Forwarded-For`; truy cập thẳng cổng 3000 cho phép giả IP để dò mật khẩu không giới hạn. Tường lửa chỉ mở 22, 80, 443.
- Nếu thay Caddy bằng nginx: phải dùng `proxy_set_header X-Forwarded-For $remote_addr;` (**không** dùng `$proxy_add_x_forwarded_for`).
- Không commit `/opt/it-tool-hub/shared/.env` hay private key deploy vào Git.
- Không chạy `npm run db:seed` trên database production.

## Sự cố thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| Trình duyệt báo lỗi chứng chỉ / không vào được HTTPS | DNS chưa trỏ về VPS hoặc chưa cập nhật xong. Kiểm tra `nslookup hub.congty.vn`, rồi `journalctl -u caddy -n 50`. |
| Đăng nhập xong bị đẩy lại `/login` | Đang vào bằng `http://` hoặc IP. Dùng `https://tên-miền`. `SITE_URL` trong `.env` phải đúng tên miền. |
| Workflow lỗi `Host key verification failed` | `VPS_KNOWN_HOSTS` sai hoặc VPS đã cài lại. Chạy lại `ssh-keyscan` và cập nhật secret. |
| Workflow lỗi `Permission denied (publickey)` | Public key chưa nằm trong `/home/deploy/.ssh/authorized_keys`, hoặc `VPS_SSH_KEY` dán thiếu dòng đầu/cuối. |
| Deploy báo `không vượt qua health check` | Đã tự quay lại bản cũ. Xem `journalctl -u it-tool-hub -n 100` và `curl -s 127.0.0.1:3000/api/health` (trường `reason`). |
| Lỗi ở bước `prisma migrate deploy` | Bản cũ vẫn chạy (chưa đổi). Lần đầu deploy Prisma cần tải migration engine từ `binaries.prisma.sh`: kiểm tra VPS có ra Internet được. |
| `/api/health` → `db_unreachable` | PostgreSQL không chạy: `systemctl status postgresql`, `journalctl -u postgresql -n 50`. |
| Hết dung lượng đĩa | `du -sh /opt/it-tool-hub/* /var/log/* \| sort -h`. Giảm `BACKUP_KEEP_DAYS`; `journalctl --vacuum-size=200M`. |
| App bị khởi động lại liên tục, log có `MemoryMax` | App dùng quá 1.7GB RAM: tăng `MemoryMax` trong `/etc/systemd/system/it-tool-hub.service` (`systemctl daemon-reload` sau khi sửa) hoặc nâng RAM VPS. |
