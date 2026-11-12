# Chuyển dữ liệu từ các dự án cũ vào Hub

Chạy **một lần**, trên máy của bạn, **sau khi** database Hub (Neon) đã có bảng (bản Production đầu tiên đã deploy, hoặc `npm run db:deploy`) và **trước khi** mọi người bắt đầu nhập dữ liệu mới vào Hub.

Nguyên tắc của hai script:

- **Chỉ đọc nguồn**: Docs-api được mở trong transaction `READ ONLY`, MongoDB của OurTask chỉ dùng lệnh `find`. Hai hệ thống cũ chạy tiếp bình thường.
- **Chạy lại an toàn**: bản ghi đã chuyển được nhận ra và bỏ qua (Docs: theo id; OurTask: theo `_id` cũ lưu ở cột `legacyId`).
- **Gộp tài khoản theo email**: cùng một người ở hai hệ thống thành một tài khoản Hub có quyền ở cả hai công cụ.
- **Chế độ thử** `--dry-run`: chạy toàn bộ trong một transaction rồi hoàn tác, chỉ in số lượng.
- Không ai trở thành Super Admin trừ khi liệt kê ở `--super-admins=email1,email2`.

`DATABASE_URL` quyết định database Hub được ghi. Trên máy, `.env` đang trỏ tới PostgreSQL local; để ghi vào Neon, đặt biến trong cửa sổ lệnh (ghi đè `.env`).

## 1. Tài liệu API (Docs-api → Hub)

```powershell
$env:DATABASE_URL = "postgresql://...neon.tech/neondb?sslmode=require"      # database Hub
$env:SOURCE_DOCS_DATABASE_URL = "postgresql://...database của Docs-api..."
npm run migrate:docs -- --dry-run
npm run migrate:docs -- --super-admins=admin@congty.vn
```

- Vai trò cũ ADMIN / EDITOR / REVIEWER → vai trò trong công cụ Tài liệu API. Mật khẩu giữ nguyên (cùng thuật toán scrypt).
- Chuyển: space, thành viên space, danh mục, menu, tài liệu + phiên bản + lịch sử duyệt, hình ảnh, API (phiên bản, nhóm, endpoint, tham số, response, lịch sử thay đổi, ví dụ, schema), mã lỗi, lịch sử import, phản hồi, nhật ký, từ khóa tìm kiếm.
- Không chuyển phiên đăng nhập: mọi người đăng nhập lại ở Hub.
- Đường dẫn công khai `/docs/<space>/...` và `/api/media/<id>` giữ nguyên, nên link cũ trong tài liệu vẫn đúng khi trỏ tên miền về Hub.

## 2. Công việc (OurTask → Hub)

```powershell
$env:DATABASE_URL = "postgresql://...neon.tech/neondb?sslmode=require"
$env:SOURCE_OURTASK_MONGODB_URI = "mongodb+srv://..."
$env:SOURCE_OURTASK_DB_NAME = "ourtask"
npm run migrate:tasks -- --dry-run
npm run migrate:tasks
```

- Vai trò cũ admin / manager / member → Quản trị / Quản lý / Thành viên trong công cụ Công việc. **OurTask cho phép tự đăng ký làm admin**: script in danh sách người có vai trò Quản trị, hãy rà lại ở `/admin/users`.
- Mật khẩu bcrypt của OurTask vẫn đăng nhập được và được tự đổi sang scrypt ở lần đăng nhập đầu.
- Ở Hub **mỗi công việc phải thuộc một dự án**, còn OurTask không gắn công việc với dự án: mọi công việc được chuyển vào dự án **"Chung"** (tạo tự động nếu chưa có). Sau khi chuyển, mở trang Công việc, lọc dự án "Chung" và chuyển từng việc sang dự án đúng; khi "Chung" hết việc có thể xóa nó.
- Người phụ trách ở OurTask chỉ là chuỗi tên: script ghép với tài khoản Hub có cùng tên (không phân biệt hoa/thường). Không ghép được thì để trống và ghi tên cũ vào ghi chú của công việc; script in danh sách các tên này.
- Chủ đề "General" → "Chung". Ngày bắt đầu / kết thúc / hạn chót, thành viên và yêu cầu chờ duyệt được giữ.

Nên chạy Docs trước rồi OurTask (thứ tự không bắt buộc). Sau khi chuyển: đăng nhập bằng tài khoản Super Admin, kiểm tra `/admin/users`, rồi xóa các biến môi trường vừa đặt (`Remove-Item Env:SOURCE_OURTASK_MONGODB_URI`...).

## 3. Giọng nói (365VoiceSpeech)

Không có dữ liệu cần chuyển: lịch sử và file kết quả của bản cũ nằm trong `data/` trên máy chạy nó. Bản trong Hub không lưu âm thanh trên server.
