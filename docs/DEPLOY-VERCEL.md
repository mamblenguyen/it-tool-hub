# Triển khai IT Tool Hub lên Vercel (CI/CD qua GitHub, một database PostgreSQL)

Sau khi cài đặt xong, **mỗi lần push lên `production_vercel` và CI xanh, website tự động cập nhật**. Commit làm hỏng test **không bao giờ lên Production**. Database PostgreSQL được tạo và nối vào project ngay trong dashboard Vercel (mục **Storage**).

```
push production_vercel ─▶ GitHub Actions "CI": lint · typecheck · test (DB thật) · build · smoke test
                │ xanh
                ▼
             GitHub Actions "Deploy Vercel" ─▶ Vercel build: prisma generate → prisma migrate deploy → next build
                                                 → phát hành Production → health check /api/health
push nhánh khác / Pull Request ─▶ CI  +  Vercel tự tạo bản Preview (địa chỉ riêng, không chạy migration)
```

`vercel.json` tắt việc Vercel tự deploy nhánh `main` và `production_vercel` (`git.deploymentEnabled`), nên Production chỉ được phát hành qua workflow `deploy-vercel.yml` sau khi CI xanh.

## Bước 0. Những điều cần biết trước

| Chủ đề | Thực tế khi chạy trên Vercel |
|---|---|
| Cơ sở dữ liệu | Vercel không tự chạy database. Mục **Storage** nối project với PostgreSQL của đối tác (hiện chủ yếu là Neon) và **tự điền biến môi trường** vào project. Gói miễn phí và giá thay đổi theo thời điểm, xem trong dashboard. |
| Database "ngủ" | Một số gói miễn phí tạm dừng database khi không dùng; lần truy cập đầu tiên sau đó có thể chậm vài giây. |
| Giới hạn tốc độ (rate limit) | Lưu trong chính database (bảng `RateLimit`), nên mọi instance của Vercel dùng chung bộ đếm. Không cần Redis. |
| Kích thước upload | Vercel từ chối request lớn hơn khoảng 4.5MB, nên file OpenAPI tối đa **4MB**, ảnh tối đa 2MB. |
| Tìm kiếm | Không phân biệt hoa/thường nhưng **có phân biệt dấu** tiếng Việt (gõ "sap" sẽ không ra "sắp"). |
| Gói Vercel | Điều khoản gói Hobby chỉ cho dự án **cá nhân hoặc phi thương mại**. Dùng cho công ty hoặc có doanh thu thì phải lên gói Pro. |
| Công cụ Giọng nói | Chạy trên trình duyệt người dùng: lần đầu tải mô hình từ `huggingface.co` và thư viện WASM từ `cdn.jsdelivr.net` / `cdnjs.cloudflare.com`. Nếu mạng công ty chặn các tên miền này, công cụ không chạy được. |
| Bí mật | Chuỗi kết nối chỉ nằm trong Vercel (và máy bạn khi cần chạy lệnh), **không bao giờ commit** vào Git. |

## Khác biệt so với bản chạy trên VPS

| Phần | Trên Vercel | Muốn đổi |
|---|---|---|
| Bản tin tổng hợp từ báo | **Tắt** (mở công khai thì cần giấy phép trang tổng hợp) | Thêm biến `FEATURE_NEWS=1` rồi Redeploy |
| Đấu online cờ vua, cờ tướng, Battleship | **Tắt** (game người chơi đấu nhau qua máy chủ thuộc diện phải cấp phép). Vẫn chơi với máy và hai người một máy | Thêm biến `FEATURE_ONLINE_GAMES=1` rồi Redeploy |
| Thông báo nhắc việc | Gửi **một lượt khoảng 7 giờ sáng** cho mọi lời nhắc trong ngày | Xem "Nhắc đúng giờ" bên dưới |
| Sao lưu `/api/automation/backup` (n8n) | Không chạy (không có `pg_dump`) | Dùng **Quản trị → Sao lưu**, xem [SAO-LUU.md](SAO-LUU.md) |
| File MP3 bài nghe | Tối đa 4MB | |

**Nhắc đúng giờ (không bắt buộc):** đặt biến `CRON_SECRET` (chuỗi ngẫu nhiên dài), rồi dùng một dịch vụ hẹn giờ ngoài gọi `GET https://TEN-MIEN/api/reminders/cron?exact=1` kèm header `Authorization: Bearer <CRON_SECRET>`. Mỗi lần gọi đánh thức database khoảng 5 phút: gọi mỗi 30 phút tốn chừng 30 CU-giờ một tháng trong hạn mức 100 của Neon miễn phí, gọi mỗi 5 phút thì database không bao giờ nghỉ và sẽ hết hạn mức.

## Chuyển dữ liệu từ VPS sang Neon

Làm khi đã quyết định dừng VPS. Dữ liệu trong Neon sẽ bị **thay toàn bộ** bằng dữ liệu của VPS.

1. Trên VPS, dừng ứng dụng để không có dữ liệu mới, rồi sao lưu:
   ```bash
   sudo systemctl stop it-tool-hub
   /opt/it-tool-hub/bin/backup.sh manual
   ls -t /opt/it-tool-hub/backups | head -1
   du -sh /opt/it-tool-hub/backups/*      # bản nén; Neon miễn phí chứa tối đa 1 GB
   ```
2. Trong trang Neon, lấy chuỗi kết nối **trực tiếp** (không qua pooler). Nếu database Neon đang có dữ liệu cần giữ, sao lưu nó trước.
3. Trên VPS (đã có sẵn công cụ PostgreSQL 17), xóa sạch database Neon rồi khôi phục. **Lệnh đầu xóa mọi thứ đang có trong Neon**, kiểm tra kỹ chuỗi kết nối:
   ```bash
   export NEON='postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require'
   psql "$NEON" -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
   pg_restore --no-owner --single-transaction --dbname="$NEON" /opt/it-tool-hub/backups/TEN-FILE.dump
   unset NEON
   ```
   Neon nên dùng PostgreSQL 17 trở lên (cùng hoặc mới hơn VPS).
4. Deploy Vercel (đẩy `production_vercel`), mở `/api/health`, đăng nhập bằng tài khoản cũ và kiểm tra vài công cụ.
5. Ổn rồi mới tắt hẳn VPS; giữ lại file `.dump` ở nơi an toàn. Chưa ổn thì `sudo systemctl start it-tool-hub` để chạy lại VPS.

Đổi địa chỉ trang thì mọi người phải đăng nhập lại và **bật lại thông báo**; dữ liệu chỉ lưu trong trình duyệt (ví dụ thành tích game) không đi theo sang tên miền mới.

## Bước 1. Chuẩn bị tài khoản

1. Tài khoản **GitHub** và tài khoản **Vercel** (đăng nhập Vercel bằng GitHub).
2. Trên máy (chỉ để tạo tài khoản admin): Node.js 22 trở lên, Git. Kiểm tra bằng `node -v` và `git --version`.

## Bước 2. Mã nguồn trên GitHub

Repo đã được tạo sẵn ở chế độ **Private**. Nếu cần tạo lại:

```bash
git init -b main
git add -A
git commit -m "Initial commit"
gh repo create it-tool-hub --private --source . --remote origin --push
```

(không có `gh`: tạo repo **Private** rỗng ở <https://github.com/new> rồi `git remote add origin <url>` và `git push -u origin main`).

## Bước 3. Kết nối Vercel với GitHub

1. Vào <https://vercel.com/new> (hoặc **Add New… → Project**).
2. Ở *Import Git Repository*, chọn repo `it-tool-hub`. Nếu không thấy repo, bấm *Adjust GitHub App Permissions* và cấp quyền cho repo này. Đây là bước **duy nhất** nối Vercel với GitHub.
3. Giữ mặc định: **Framework Preset** `Next.js`, **Root Directory** `./`. `vercel.json` đã đặt Build Command là `npm run build:vercel`.
4. Bấm **Deploy**. Lần đầu này site sẽ báo lỗi vì chưa có database; đó là bình thường, làm tiếp Bước 4.

## Bước 3b. Cho GitHub Actions quyền phát hành (CD)

1. **Token:** Vercel → ảnh đại diện → **Account Settings → Tokens → Create**. Tên `github-actions-it-tool-hub`, Scope: tài khoản của bạn, Expiration tùy chọn (nhớ gia hạn khi hết hạn). Sao chép token (chỉ hiện một lần).
2. **ID:** Vercel → project → **Settings → General**: sao chép **Project ID**. Vercel → **Account Settings → General**: sao chép **Vercel ID** (đây là `VERCEL_ORG_ID` của tài khoản cá nhân; nếu project thuộc Team thì lấy **Team ID** trong Team Settings).
3. GitHub → repo → **Settings → Secrets and variables → Actions**:

   | Loại | Tên | Giá trị |
   |---|---|---|
   | Secret | `VERCEL_TOKEN` | token ở bước 1 |
   | Variable | `VERCEL_ORG_ID` | Vercel ID / Team ID |
   | Variable | `VERCEL_PROJECT_ID` | Project ID |
   | Variable | `SITE_URL` | `https://TEN-PROJECT.vercel.app` (dùng cho health check sau deploy) |

   Hoặc bằng GitHub CLI: `gh secret set VERCEL_TOKEN` (dán token khi được hỏi), `gh variable set VERCEL_ORG_ID --body "..."`, tương tự cho hai biến còn lại.
4. Workflow **Deploy Vercel** không làm gì cho tới khi có `VERCEL_PROJECT_ID`.

## Bước 4. Tạo database PostgreSQL trong Vercel

1. Mở project trên Vercel → tab **Storage** (hoặc **Marketplace**).
2. Bấm **Create Database**, chọn **Neon** (Postgres), đồng ý điều khoản, chọn vùng **Singapore** (cùng vùng với hàm của Vercel, xem Bước 8) và gói phù hợp.
3. Khi được hỏi *Connect Project*, chọn project `it-tool-hub` và chọn môi trường **Production** (có thể thêm Preview/Development; xem mục "Preview và database").
4. Vercel tự thêm các biến môi trường vào project (**Settings → Environment Variables**). Thường gồm `DATABASE_URL` (kết nối qua pooler, dùng cho ứng dụng), `DATABASE_URL_UNPOOLED` (kết nối trực tiếp, dùng cho migration) và các biến `POSTGRES_*`. Ứng dụng hiểu cả `DATABASE_URL` lẫn `POSTGRES_URL`, và migration dùng chuỗi trực tiếp nếu có.

Nếu vì lý do nào đó không thấy biến nào được thêm, tự thêm `DATABASE_URL` với chuỗi kết nối lấy từ trang quản lý database (dạng `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require`).

## Bước 5. Thêm `SITE_URL` và deploy lại

1. **Settings → Environment Variables → Add**:

   | Name | Value | Environment |
   |---|---|---|
   | `SITE_URL` | `https://TEN-PROJECT.vercel.app` | Production |

   (Địa chỉ công khai của site, dùng cho canonical và sitemap. Sửa lại khi có tên miền riêng, Bước 8.) **Không** thêm `SEED_ADMIN_PASSWORD`.
2. GitHub → **Actions → Deploy Vercel → Run workflow** (biến môi trường chỉ có hiệu lực ở bản deploy mới). Hoặc Vercel → **Deployments** → bản mới nhất → `⋯` → **Redeploy**.
3. Trong log build có dòng `> prisma migrate deploy (production)` và `All migrations have been successfully applied`: các bảng đã được tạo tự động.
4. Mở `https://TEN-PROJECT.vercel.app/api/health`. Kết quả mong đợi: `{"status":"ok"}`. Nếu khác, trường `reason` và `hint` nói rõ cách sửa (ví dụ `missing_database_url`: biến chưa được đặt hoặc chưa Redeploy).

## Bước 6. Tạo tài khoản Super Admin đầu tiên

Chạy **một lần** trên máy bạn, sau khi `/api/health` báo `ok`. Không chạy `npm run db:seed` trên production (nó tạo dữ liệu mẫu và mật khẩu mặc định).

1. Lấy chuỗi kết nối: Vercel → **Storage** → chọn database → mở trang quản lý của Neon (nút *Open in Neon*) → **Connection details** → sao chép chuỗi kết nối (dạng `postgresql://...?sslmode=require`). Chuỗi trực tiếp hay qua pooler đều dùng được cho bước này.
2. Trong thư mục dự án:

**PowerShell:**
```powershell
npm install
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
npm run admin:create
Remove-Item Env:DATABASE_URL
```

**Git Bash / macOS / Linux:**
```bash
npm install
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require" npm run admin:create
```

Script hỏi email, tên hiển thị và mật khẩu (tối thiểu 12 ký tự, nhập ẩn, hỏi hai lần). Thành công sẽ in `Đã tạo Super Admin ...`. Super Admin quản lý mọi tài khoản và có toàn quyền ở mọi công cụ; các tài khoản khác tạo ở `/admin/users`. Chạy lại với cùng email sẽ đặt lại mật khẩu và đăng xuất mọi phiên của tài khoản đó. (`DATABASE_URL` đặt trong cửa sổ này ghi đè file `.env`, không ảnh hưởng database local.)

## Bước 7. Kiểm tra sau khi deploy

1. Mở địa chỉ site khi chưa đăng nhập: phải chuyển tới `/login`.
2. Đăng nhập bằng tài khoản ở Bước 6: trang chủ hiện mọi công cụ, trò chơi và thẻ **Quản trị Hub** (Super Admin có quyền ở tất cả).
3. **Quản trị Hub → Người dùng & phân quyền**: tạo một tài khoản thử, cấp quyền một công cụ. Đăng nhập tài khoản đó (cửa sổ ẩn danh): phải đổi mật khẩu tạm, sau đó chỉ thấy công cụ đã được cấp.
4. **Tài liệu API** (`/docs/manage`): tạo space, import file mẫu (xem *Hướng dẫn import API*), mở `/docs/<slug>`.
5. **Công việc** (`/tasks`): tạo một việc ở chế độ Danh sách, kéo thả trên Kanban.
6. **Giọng nói** (`/voice`): đọc thử một câu (lần đầu tải mô hình ~63MB), ghi âm thử (trình duyệt hỏi quyền micro).
7. `/admin/audit`: thấy các thao tác vừa làm.

Nếu lỗi, mở `/api/health` và xem Vercel → project → **Logs**.

## Bước 7b. Chuyển dữ liệu từ Docs-api và OurTask

Làm một lần, trước khi mọi người bắt đầu dùng Hub: xem [CHUYEN-DU-LIEU.md](CHUYEN-DU-LIEU.md).

## Bước 8. Tên miền riêng, `SITE_URL` và vùng chạy hàm

- **Tên miền:** Vercel → project → **Settings → Domains → Add**, nhập tên miền, làm theo giá trị DNS Vercel hiển thị. HTTPS được cấp tự động. Sau đó sửa `SITE_URL` thành `https://ten-mien-cua-ban.com` và **Redeploy**.
- **Vùng chạy hàm:** `vercel.json` đặt `"regions": ["sin1"]` (Singapore). Hàm nên đặt **gần database**; nếu database ở vùng khác, sửa giá trị này (ví dụ `hnd1` Tokyo, `iad1` Washington D.C.) rồi commit. Gói Hobby chỉ chọn được một vùng.

---

# CI/CD hoạt động như thế nào

## Mỗi lần `git push`

| Bạn làm | CI (GitHub Actions) | CD (Vercel) |
|---|---|---|
| Push lên `production_vercel` | Chạy kiểm tra | **Chỉ khi CI xanh**: workflow "Deploy Vercel" build trên Vercel và **phát hành Production**, tự chạy migration database, rồi kiểm tra `/api/health` |
| Push lên nhánh khác / mở Pull Request | Chạy kiểm tra | Tạo bản **Preview** với địa chỉ riêng; **không** chạy migration |

- **CI** (`.github/workflows/ci.yml`): dựng PostgreSQL tạm, áp migration, chạy lint, typecheck, toàn bộ test (có test tích hợp với database thật), build production, và `npm run smoke` (kiểm tra bảo mật/phân quyền qua HTTP). Kết quả hiện ở tab **Actions** và dấu ✓/✗ cạnh commit.
- **CD** (Vercel): `npm run build:vercel` = `prisma generate` → `prisma migrate deploy` (chỉ Production) → `next build`. Nếu migration hoặc build lỗi thì **không phát hành**, website tiếp tục chạy bản cũ.
- Production **chờ CI**: CI đỏ thì không phát hành, website tiếp tục chạy bản cũ. Nếu trong lúc CI chạy đã có commit mới hơn trên `main`, lần deploy cũ tự bỏ qua (commit mới sẽ tự deploy sau khi CI của nó xanh).
- Health check sau deploy đỏ (vd: database lỗi) thì workflow báo lỗi; dùng **Instant Rollback** (mục "Quay lại bản cũ") nếu cần.
- Vẫn nên làm việc bằng Pull Request để xem bản Preview trước khi merge.

## Quy trình làm việc đề xuất

```bash
git switch -c tinh-nang-moi
# ... sửa code ...
git add -A && git commit -m "Mô tả thay đổi"
git push -u origin tinh-nang-moi
# mở Pull Request trên GitHub → xem CI + bản Preview → Merge → tự động lên Production
```

## Khi thay đổi cấu trúc database

1. Sửa file schema của công cụ trong `prisma/schema/` (`core.prisma`, `docs.prisma`, `tasks.prisma`...), chạy `npx prisma migrate dev --name ten_thay_doi` trên máy (database local), commit cả thư mục `prisma/migrations`.
2. Push và merge vào `main`: bước build của Vercel tự áp migration lên database Production.

**Quan trọng:** migration chạy **trước** khi bản code mới được phát hành, và nếu build lỗi sau đó thì database đã thay đổi trong khi code cũ vẫn chạy. Vì vậy hãy viết thay đổi **tương thích ngược** (thêm cột/bảng; chia nhỏ việc xóa hoặc đổi tên làm hai lần deploy). Không có cách tự hoàn tác migration.

## Preview và database

- Mặc định bản Preview **không** chạy migration, nhưng vẫn **đọc/ghi dữ liệu thật** nếu biến database cũng được gán cho môi trường Preview. Ở Bước 4, chỉ nối database với môi trường **Production**; hoặc tạo thêm một database thử nghiệm riêng cho Preview.
- Khi Preview đã có database riêng, thêm biến `MIGRATE_ON_PREVIEW=true` (chỉ môi trường Preview) để bản Preview tự áp migration lên database đó. Nhớ chạy `npm run admin:create` với chuỗi kết nối của database thử nghiệm để có tài khoản đăng nhập.

## Quay lại bản cũ

Vercel → **Deployments** → chọn bản deploy cũ đang chạy tốt → `⋯` → **Promote to Production** (hoặc *Instant Rollback*). Việc này **không** hoàn tác migration database.

## Chạy trên máy (phát triển)

```bash
npm install
cp .env.example .env          # DATABASE_URL trỏ tới PostgreSQL local dưới đây
npm run db:local              # PostgreSQL 17 trong thư mục .pgdata (không cần Docker); tắt: npm run db:local:stop
npm run db:deploy             # tạo bảng
npm run db:seed               # dữ liệu mẫu (chỉ để thử trên máy)
npm run dev
```

Kiểm tra trước khi push: `npm run lint && npm run typecheck && npm test`, rồi `npm run build && npm run smoke` (smoke dùng database tạm, không đụng dữ liệu thật; cần role được phép tạo database, như role `hub` của `npm run db:local`).

## Danh sách kiểm tra bảo mật

- [ ] Repo GitHub là **Private**.
- [ ] `.env` không nằm trong Git (`git ls-files | grep "^.env$"` không in gì).
- [ ] Đã đổi mật khẩu mặc định; production không chạy `db:seed`.
- [ ] Chuỗi kết nối chỉ nằm trong Vercel; bật **Sensitive** cho biến nếu có tùy chọn.
- [ ] Bật sao lưu của nhà cung cấp database (xem gói bạn chọn).
- [ ] Bật xác thực hai lớp cho GitHub và Vercel.
- [ ] Xem lại giới hạn rate limit ở Bước 0 nếu site công khai ra Internet.

## Sự cố thường gặp

Bắt đầu bằng cách mở **`/api/health`**: nó báo chính xác nguyên nhân thường gặp nhất.

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| `/api/health` → `missing_database_url` | Chưa có biến database cho môi trường Production, hoặc chưa Redeploy sau khi thêm. |
| `/api/health` → `schema_not_migrated` | Kết nối được nhưng chưa có bảng. Bản build trước đó chạy khi chưa có database. Redeploy và xem log build có dòng `prisma migrate deploy`. |
| `/api/health` → `db_unreachable` | Sai host, hoặc database miễn phí đang "ngủ"/bị tạm dừng (thử lại sau vài giây), hoặc firewall chặn. |
| `/api/health` → `db_auth_failed` | Sai user/mật khẩu (có thể do mật khẩu đã được đổi trong trang quản lý database). |
| `/api/health` → `db_tls_error` | Thiếu `?sslmode=require` trong chuỗi kết nối. |
| `/api/health` → `invalid_database_url` | Chuỗi sai định dạng; mật khẩu có ký tự đặc biệt phải mã hóa URL (`@` → `%40`, `/` → `%2F`, `#` → `%23`, `?` → `%3F`, `%` → `%25`). |
| Build lỗi ở bước `prisma migrate deploy`, log ghi `P1001` | Không kết nối được database lúc build. Kiểm tra biến `DATABASE_URL_UNPOOLED`/`DATABASE_URL` của Production và trạng thái database. |
| Lỗi `P3009` (migration "failed") | Một migration trước đó dở dang. Sửa nguyên nhân rồi xem `npx prisma migrate resolve --help`, đối chiếu bảng `_prisma_migrations`. |
| Migration lỗi ở `CREATE EXTENSION pg_trgm` | Nhà cung cấp không cho tạo extension. Neon cho phép; với nhà cung cấp khác, bật extension `pg_trgm` trong trang quản lý rồi chạy lại. |
| Log build ghi `skipping database migrations` ở bản Production | Biến database chưa được gán cho môi trường Production. Gán rồi **Redeploy**. |
| Build lỗi `Cannot find module '@/generated/prisma/client'` | Build Command bị ghi đè trong dashboard. Xóa ghi đè để dùng `npm run build:vercel` trong `vercel.json`. |
| Đăng nhập xong bị chuyển lại `/login` | Trình duyệt chặn cookie hoặc đang truy cập bằng `http://`. Cookie phiên là `secure` ở production nên cần **https**. |
| Import file báo lỗi 413 hoặc "quá lớn" | File vượt 4MB. Tách theo module. |
| Trang **Hướng dẫn import API** báo thiếu file | Thư mục `samples/` chưa được commit. Chạy `git ls-files samples`. |
| CI đỏ ở bước `npm test` hoặc `npm run smoke` | Mở log trong tab **Actions** để xem test nào lỗi; tái hiện trên máy bằng đúng lệnh đó. |
| Quên mật khẩu Super Admin | Chạy lại `npm run admin:create` với cùng email (Bước 6). Người dùng khác: Super Admin bấm *Đặt lại mật khẩu* ở `/admin/users`. |
| Đăng nhập được nhưng không thấy công cụ | Tài khoản chưa được cấp quyền công cụ đó: Super Admin cấp ở `/admin/users`. |
| Giọng nói: không tải được mô hình | Mạng chặn `huggingface.co` / `cdn.jsdelivr.net`; hoặc trình duyệt cũ. Dùng Chrome/Edge mới. |
| Giọng nói: không ghi âm được | Trình duyệt chưa được cấp quyền micro cho trang, hoặc trang chạy bằng `http://` (micro cần https). |
