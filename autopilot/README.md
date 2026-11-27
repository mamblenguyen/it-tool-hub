# Autopilot

Giao việc cho Claude trên máy/VPS của bạn. Bạn tick việc và bấm xác nhận trên IT Tool Hub; worker tự sửa code, chạy
kiểm tra, commit, push và mở PR. Không bao giờ tự merge vào nhánh chính.

```
Điện thoại/trình duyệt ──► IT Tool Hub (Vercel, trang /autopilot, lưu trong DB)
                                   ▲
                                   │ worker chủ động gọi ra mỗi 5 giây (không mở cổng nào)
                        VPS/PC có Claude đã đăng nhập (autopilot/worker.mjs)
```

## Chạy bằng đăng nhập gói Claude, không tốn API credits
Worker gọi CLI `claude -p`. Nó xóa `ANTHROPIC_API_KEY` khỏi môi trường của Claude nên luôn dùng đăng nhập gói.

## Cài đặt
1. **Tạo token** (một chuỗi ngẫu nhiên dài):
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. **Hub (Vercel)**: đặt biến `AUTOPILOT_WORKER_TOKEN` = token trên, deploy lại. Migration `autopilot` chạy cùng deploy.
3. **Cấp quyền**: Quản trị → Người dùng & phân quyền → cấp tool *Autopilot* (vai trò *Điều khiển*) cho người tin cậy.
   Việc đã xác nhận sẽ chạy lệnh trên máy worker, nên chỉ cấp cho người bạn tin.
4. **Máy worker (Ubuntu 22.04/24.04)**: upload thư mục `autopilot/` rồi chạy
   `HUB_URL="https://<domain-hub>" HUB_WORKER_TOKEN="<token>" bash setup-ubuntu.sh`
   Sau đó đăng nhập 1 lần: `sudo -u autopilot -i claude` và `sudo -u autopilot -i gh auth login`.
5. Mở Hub → Autopilot. Khi huy hiệu hiện **Worker online**, thêm dự án (đường dẫn repo trên máy worker, vd.
   `/home/autopilot/it-tool-hub`, hoặc URL git).

Chạy thử ngay trên máy Windows: `$env:HUB_URL="http://localhost:3000"; $env:HUB_WORKER_TOKEN="..."; node autopilot/worker.mjs`.

## Cách hoạt động
- **Quét:** mỗi ngày vào giờ đặt ở Quản trị → Cài đặt theo tool → Autopilot (mặc định 08:00), hoặc khi bấm *Quét ngay*,
  Claude đọc dự án (chỉ đọc), viết báo cáo và đề xuất tối đa 8 việc. Bạn cũng tự thêm việc được.
- **Xác nhận:** tick việc rồi bấm *Xác nhận thực hiện*. Từ đó không cần thao tác gì thêm.
- **Thực hiện:** worker tạo git worktree riêng + nhánh `ai/<id>-...`, Claude sửa code, chạy các lệnh kiểm tra của dự án
  (tự sửa tối đa 3 vòng), commit, push nhánh và mở PR (nếu dự án bật). Qua kiểm tra mới commit.
- **Báo lại:** trạng thái, log trực tiếp, diff và link PR hiện trên Hub. Việc ở "Xong · chờ bạn xem" là chờ bạn xem PR rồi merge.
- Hết hạn mức gói: worker tự tạm dừng 30 phút rồi chạy lại. Worker tắt/khởi động lại: việc đang dở được xếp lại hàng đợi.

## Nhiều tài khoản Claude và GitHub
Thêm ở Hub → Autopilot → **Tài khoản Claude & GitHub** (không cần SSH vào VPS).
- **Claude:** đăng nhập sẵn trên máy worker luôn được dùng đầu tiên. Khi nó hết hạn mức, worker tự chuyển sang các tài khoản bạn
  thêm theo thứ tự ưu tiên và làm tiếp đúng việc đang dở. Chỉ khi tất cả đều hết, worker mới tạm dừng 30 phút rồi xếp lại việc.
  Token lấy bằng `claude setup-token` (chạy ở máy có trình duyệt, đăng nhập đúng tài khoản cần thêm). Không nhận API key `sk-ant-api…`
  vì loại này tính tiền theo token.
- **GitHub:** thêm personal access token (fine-grained: Contents + Pull requests = Read and write). Mỗi dự án chọn tài khoản của nó,
  nên dùng được cho repo của tài khoản/tổ chức khác. Dự án không chọn thì dùng đăng nhập GitHub sẵn có trên máy worker.
- Token mã hóa AES-256-GCM trong DB bằng khóa `AUTOPILOT_SECRET_KEY` (nên đặt riêng trên Vercel; chưa đặt thì dùng
  `AUTOPILOT_WORKER_TOKEN`). Đổi khóa thì token đã lưu phải nhập lại. Trình duyệt không bao giờ nhận lại token; worker chỉ xin khi cần
  và giữ trong bộ nhớ.
- Tài khoản mới thêm được worker tự kiểm tra (Claude: một lệnh rất nhẹ; GitHub: `gh api user`) và hiện "Dùng được" hoặc lý do lỗi.

## An toàn
- Hub không gọi vào worker; worker chỉ gọi ra, xác thực bằng `AUTOPILOT_WORKER_TOKEN`.
- Worker chỉ làm việc trong thư mục home của tài khoản `autopilot` (đổi bằng `AUTOPILOT_ROOTS`, cách nhau dấu phẩy).
- Claude bị cấm `git push/commit/checkout/reset`, `rm`, `WebFetch`; hệ thống tự commit/push sau khi qua kiểm tra.
- Mỗi dự án chỉ 1 việc một lúc; mỗi việc trong worktree riêng, không đụng thư mục làm việc chính.
- Người có vai trò *Điều khiển* sửa được "lệnh kiểm tra" và "lệnh cài đặt" của dự án; các lệnh này chạy trên máy worker.
  Hãy giữ khóa/`.env` của các web thật ngoài thư mục home của tài khoản `autopilot`.

## Chế độ local (không cần Hub)
`npm run autopilot` mở dashboard riêng ở http://127.0.0.1:4777 (xem link có token trong log). Dữ liệu ở `autopilot/data/`.

## Tự cập nhật (chế độ worker)

Worker tự tải mã mới từ nhánh `main` của GitHub (mặc định repo `mamblenguyen/it-tool-hub`) sau 30 giây khi khởi động, rồi mỗi 10 phút. Chỉ cập nhật khi không có việc nào đang chạy; mọi file được tải và kiểm tra cú pháp trước, rồi mới thay, xong thì worker thoát để systemd chạy lại bằng mã mới. Dùng `gh` đã đăng nhập (repo riêng tư cũng được).

Biến môi trường (tùy chọn): `AUTOPILOT_AUTOUPDATE=off` để tắt, `AUTOPILOT_UPDATE_REPO`, `AUTOPILOT_UPDATE_BRANCH`.
