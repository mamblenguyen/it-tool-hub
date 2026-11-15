# IT Tool Hub

Cổng công cụ nội bộ của công ty: **một source code, một database PostgreSQL, một tài khoản** cho mọi công cụ, phân quyền theo từng công cụ.

| Công cụ | Đường dẫn | Nguồn gốc | Vai trò trong công cụ |
|---|---|---|---|
| Tài liệu API | `/docs/manage` (quản trị), `/docs/<space>` (trang đọc, có thể công khai) | Docs-api | Quản trị · Biên tập · Người duyệt |
| Công việc | `/tasks` | OurTask | Quản trị · Quản lý · Thành viên |
| Giọng nói | `/voice` | 365VoiceSpeech (viết lại, chạy trên trình duyệt) | Người dùng |
| Phân tích dự án | `/project-analyzer` | Mới | Người dùng |
| Xử lý ảnh | `/image-studio` | Mới | Người dùng |
| Chuyển PDF sang Word | `/pdf-to-word` | Mới | Người dùng |
| So sánh tài liệu | `/doc-compare` | Mới | Người dùng |
| 365 Translate Studio | `/translate-studio` | Mới (miễn phí, chạy trên trình duyệt) | Người dùng |
| AI Image Studio | `/ai-image-studio` | Mới — tạo / sửa ảnh, biến thể bằng FLUX (Cloudflare Workers AI, miễn phí theo hạn mức ngày); xoá nền, phóng to, sửa chữ trên ảnh ngay trên trình duyệt (xem [docs/ai-studio](docs/ai-studio/)) | Người dùng |
| Luyện gõ phím (trò chơi) | `/speed-typing` | Mới | Người chơi |
| Nghe & điền từ (trò chơi) | `/listen-fill`, `/listen-fill/studio` | Mới | Biên tập nội dung · Người chơi |
| 365 Word Quest (trò chơi) | `/word-quest` | Mới — Word Puzzle RPG, 3 Book · 30 chương (xem [docs/word-quest](docs/word-quest/)) | Người chơi |

- **365 Translate Studio**: chụp ảnh bằng camera / quét ảnh, PDF (OCR) → dịch Anh ↔ Việt (Google / MyMemory miễn phí, dự phòng mô hình Opus-MT offline), nhận dạng giọng nói, file âm thanh → chữ, đọc to. Không cần API key, không tốn phí.
- **Cài đặt từng công cụ** (giới hạn dung lượng, mặc định...): Super Admin chỉnh ở `/admin/tool-settings`, có hiệu lực ngay.
- **Trò chơi** lưu kỷ lục, XP, tiến độ **theo tài khoản** (đổi máy không mất). Bài nghe được **xuất bản thẳng từ Content Studio** (kèm MP3), không cần deploy lại.

Các dự án gốc (`Docs-api`, `OurTask`, `365VoiceSpeech`) **không bị sửa**; Hub là dự án mới, dữ liệu được chuyển sang bằng script chỉ đọc (xem [docs/CHUYEN-DU-LIEU.md](docs/CHUYEN-DU-LIEU.md)).

## Phân quyền

Ba tầng, kiểm tra ở server cho mọi trang, Server Action và API:

1. **Vai trò hệ thống** (`User.systemRole`): `SUPER_ADMIN` quản lý tài khoản, cấp quyền, xem nhật ký toàn Hub và có vai trò cao nhất ở mọi công cụ; `USER` chỉ có những gì được cấp.
2. **Vai trò trong công cụ** (bảng `ToolAccess(userId, tool, role)`): không có dòng = không thấy công cụ. Danh sách vai trò khai báo ở [src/core/tools/registry.ts](src/core/tools/registry.ts).
3. **Quyền trên từng bản ghi** (giữ nguyên logic từng công cụ): thành viên space (Tài liệu API); người tạo / người phụ trách / thành viên đã duyệt của công việc, dự án (Công việc).

Không có tự đăng ký: Super Admin tạo tài khoản ở `/admin/users`, người dùng phải đổi mật khẩu tạm ở lần đăng nhập đầu. Phiên đăng nhập lưu trong database (cookie `hub_session`, token chỉ lưu dạng SHA-256) nên khóa tài khoản / đổi quyền có hiệu lực ngay. Mọi thay đổi được ghi vào `AuditLog` (cột `tool` cho biết nguồn).

## Công nghệ

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind CSS 4 · Prisma 7 + PostgreSQL (`@prisma/adapter-pg`) · Zod 4 · Vitest · Recharts (thống kê) · transformers.js + Piper (giọng nói, chạy trong trình duyệt).

## Cấu trúc

```
prisma/schema/            core.prisma (tài khoản, phiên, quyền, nhật ký, rate limit) · docs.prisma · tasks.prisma
src/core/                 dùng chung: auth/, tools/registry.ts, actions/ (đăng nhập, tài khoản, quản trị), db, audit, rate-limit
src/modules/<tool>/       code riêng từng công cụ (docs/, tasks/, voice/, project-analyzer/, image-studio/, pdf-to-word/, doc-compare/, speed-typing/, listen-fill/)
src/app/                  route: /login, /docs/[space] (trang tài liệu công khai)
src/app/(hub)/             trang nội bộ có sidebar chung: / , /account, /admin/*, /docs/manage/*, /tasks/*, /voice/*, /project-analyzer/*, /image-studio, /pdf-to-word, /doc-compare, /speed-typing, /listen-fill/*
src/components/           giao diện dùng chung (ui/, shell/ = sidebar + thanh trên + Ctrl+K, theme-toggle)
scripts/                  dev-db, create-admin, migrate/ (chuyển dữ liệu), smoke test, vercel-build
```

Thêm công cụ mới: [docs/THEM-CONG-CU.md](docs/THEM-CONG-CU.md).

## Chạy trên máy

Không cần Docker hay cài PostgreSQL: `npm run db:local` chạy một PostgreSQL 17 nằm ngay trong thư mục `.pgdata`.

```bash
npm install
cp .env.example .env      # DATABASE_URL đã trỏ tới PostgreSQL local ở dưới
npm run db:local          # khởi động PostgreSQL (chạy nền; tắt bằng npm run db:local:stop)
npm run db:deploy         # tạo bảng
npm run db:seed           # CHỈ trên máy: dữ liệu mẫu + 5 tài khoản (mật khẩu ChangeMe!12345)
npm run dev               # http://localhost:3000
```

Tài khoản mẫu: `admin@example.com` (Super Admin), `editor@example.com` (Tài liệu: Biên tập, Công việc: Thành viên, Giọng nói), `reviewer@example.com` (Tài liệu: Người duyệt), `manager@example.com` (Công việc: Quản lý, Giọng nói), `member@example.com` (Công việc: Thành viên).

## Kiểm tra

```bash
npm run lint && npm run typecheck && npm test     # test tích hợp chạy trên database trong .env
npm run build && npm run smoke                    # smoke HTTP trên database tạm, tự xóa sau khi chạy
```

## Triển khai

Vercel + Neon PostgreSQL, CI/CD qua GitHub: [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md). **Hub dùng cho công ty nên cần gói Vercel Pro** (gói Hobby chỉ cho dự án phi thương mại).

VPS riêng (Ubuntu, app + PostgreSQL cùng máy, từ 2 vCPU / 4GB RAM), tự deploy qua GitHub Actions: [docs/DEPLOY-VPS.md](docs/DEPLOY-VPS.md).

**Cài như ứng dụng (PWA):** nút **Cài ứng dụng** trên thanh trên cùng (Chrome / Edge / Android; iPhone, Mac Safari có hướng dẫn) — biểu tượng riêng, cửa sổ riêng, tự cập nhật, miễn phí. Chi tiết: [docs/PWA.md](docs/PWA.md).

## Ghi chú về công cụ Giọng nói

365VoiceSpeech gốc dùng giọng Windows SAPI và mô hình Whisper 3.2GB chạy bằng Python, không thể chạy trên Vercel. Bản trong Hub chạy **hoàn toàn trên trình duyệt**: đọc văn bản bằng Piper (giọng `vi_VN-vais1000`, `25hours`, `vivos`), nhận dạng bằng Whisper base/small (WebGPU nếu có, không thì CPU). Mô hình tải từ Hugging Face ở lần đầu rồi được trình duyệt giữ lại; âm thanh và văn bản không gửi lên máy chủ (server chỉ ghi nhật ký số ký tự / số giây). Khác bản gốc: chỉ xuất WAV (không MP3), không lưu lịch sử trên server, chất lượng nhận dạng thấp hơn Whisper large-v3.

## Ghi chú về Phân tích dự án

Phân tích tĩnh source code từ GitHub public repository hoặc file ZIP upload (không chạy mã, không dùng AI). Chỉ người được cấp quyền mới gọi được API (`/api/project-analyzer/analyze`, giới hạn 10 lần/phút/người). ZIP tối đa 4 MB; mỗi file được kiểm tra kích thước và tỷ lệ nén **trước khi** giải nén (chống zip bomb), tổng source đọc vào tối đa 20 MB, file > 500 KB bị bỏ qua. Báo cáo gần nhất lưu trong trình duyệt (localStorage).

## Ghi chú về Xử lý ảnh

Chạy hoàn toàn trên trình duyệt, ảnh không gửi lên server.

- **Ảnh 360° Insta360 (.insp)**: file INSP là 2 ảnh fisheye cạnh nhau, được tự động ghép thành ảnh equirectangular 2:1 (chạy trong Web Worker; dùng thông số hiệu chỉnh ống kính trong file nếu có). Chỉnh được FOV ống kính và mức làm nét.
- **Xem 360° & chụp góc**: kéo để xoay, cuộn để zoom (WebGL, tự chuyển sang CPU nếu máy không hỗ trợ); chụp góc đang xem thành ảnh phẳng 16:9, 4:3, 1:1, 4:5, 9:16 ở độ phân giải đầy đủ.
- **Xử lý hàng loạt**: đặt tên theo mã phòng (`P302-01.jpg`…), kèm thumbnail trong thư mục `thumbs/` của ZIP; ảnh xử lý lần lượt để không tràn bộ nhớ.

## Ghi chú về Chuyển PDF sang Word

Chuyển PDF thành DOCX **chỉnh sửa được, giữ nguyên bố cục**, chạy hoàn toàn trên trình duyệt (file không gửi lên server). Mỗi trang PDF thành một section Word cùng khổ giấy; vị trí dọc của từng khối được tái tạo bằng khoảng cách đoạn và khoảng cách dòng chính xác.

| Thành phần PDF | Cách dựng lại trong Word |
|---|---|
| Font, cỡ chữ, đậm/nghiêng | Tên font nhúng trong PDF (vd. `TimesNewRomanPS-BoldMT`) → font Office tương ứng ([fonts.ts](src/modules/pdf-to-word/fonts.ts)) |
| Màu chữ | So ảnh trang đầy đủ với ảnh trang không chữ (chặn `fillText` khi render) → màu nét chữ |
| Đoạn văn | Gộp các dòng tự xuống dòng thành một đoạn; nhận canh trái/giữa/phải/đều, thụt lề, thụt dòng đầu, gạch đầu dòng, chỉ số trên/dưới |
| Cột của biểu mẫu | Chữ thẳng cột giữa các dòng (“Chức vụ:”, “Mã số thuế:”…) → tab stop đúng vị trí |
| Bảng có kẻ | Dò đường kẻ trên ảnh trang → bảng Word thật: độ rộng cột, ô gộp ngang/dọc, viền, màu nền ô |
| Bố cục nhiều cột | Bảng không viền, mỗi cột một ô |
| Gạch chân / gạch ngang | Nét kẻ mảnh ngay dưới chân chữ / cắt qua thân chữ |
| Hình, logo, con dấu, mã QR, khung | Cắt từ ảnh trang không chữ (nền trong suốt), đặt nổi đúng toạ độ trang |
| Chữ nằm cạnh bảng/khối khác | Frame Word đặt tuyệt đối theo trang |
| Trang scan | OCR (Tesseract, tiếng Việt + Anh) lấy vị trí từng từ rồi dựng lại như trên |

Giới hạn: Word phải có đúng font như PDF thì dòng chữ mới xuống dòng giống hệt (máy thiếu font thì bật tuỳ chọn **Giữ đúng chỗ xuống dòng**); chữ xoay nghiêng được giữ như hình; công thức toán, biểu đồ vector được giữ dạng hình.

## Ghi chú về So sánh tài liệu

So sánh 2 phiên bản tài liệu (hợp đồng…) và chỉ ra chính xác chữ bị **thêm / xoá / sửa / chuyển chỗ**, kể cả khi đối tác không bật Track Changes hoặc gửi lại dạng PDF. Toàn bộ xử lý chạy trên trình duyệt (file không gửi lên server; không có API route nặng nên chạy tốt trên Vercel gói miễn phí). pdf.js / OCR / thư viện `docx` chỉ được tải khi thực sự cần.

| Bước | Cách làm |
|---|---|
| Đọc DOCX | Đọc thẳng `word/document.xml` ([docx-reader.ts](src/modules/doc-compare/docx-reader.ts)): đoạn, bảng (ô gộp), textbox, **đánh số tự động** (`Điều 1.`, `a)`, kể cả đánh số theo style), Track Changes có sẵn được lấy theo trạng thái *đã chấp nhận* |
| Đọc PDF | Engine của PDF to Word (dựng đoạn & bảng từ vị trí chữ, tự OCR trang scan) + làm sạch: bỏ số trang / đầu / chân trang, nối đoạn bị ngắt giữa 2 trang ([pdf-clean.ts](src/modules/doc-compare/pdf-clean.ts)) |
| Chuẩn hoá | Unicode NFC, khoảng trắng, kiểu dấu nháy/gạch nối; tuỳ chọn bỏ qua hoa/thường, dấu câu ([text.ts](src/modules/doc-compare/text.ts)) |
| Ghép đoạn | Diff Myers trên khoá từng đoạn; vùng khác nhau ghép theo độ giống bằng quy hoạch động, cho phép 1 đoạn ↔ 2–4 đoạn (bị tách/gộp — hay gặp khi so DOCX với PDF); nhận ra đoạn **chuyển chỗ** ([compare.ts](src/modules/doc-compare/compare.ts)) |
| So từng từ | Diff Myers theo từ trong đoạn bị sửa; bảng được ghép theo hàng rồi so **từng ô** (kèm tên cột) |
| Mức độ | *Quan trọng*: số tiền, ngày, tỷ lệ, thời hạn, con số, Bên A/B, tên riêng, từ đổi nghĩa (được/không được, phải, phạt, chấm dứt…), thêm/xoá cả đoạn. *Nhỏ*: chỉ khác dấu, hoa/thường, lỗi gõ 1–2 ký tự |
| Vị trí | Nhận `Chương / Điều / 5.2 / Mục` để ghi “Điều 5 › 5.2”, bảng ghi “Bảng 1, hàng 3, cột 2 (Đơn giá)” |
| Xuất | DOCX có **Track Changes thật** (Accept/Reject trong Word — đã kiểm chứng *Accept all = bản mới, Reject all = bản gốc*), báo cáo DOCX (kèm trạng thái duyệt & ghi chú), In/PDF, sao chép danh sách ([export.ts](src/modules/doc-compare/export.ts)) |

Trạng thái duyệt từng thay đổi (Đã xem / Chấp nhận / Cần trao đổi) và ghi chú được lưu trong trình duyệt theo cặp file. Đo được: tài liệu 3.000 đoạn (~165.000 từ) so trong ~0,2 giây.

## Ghi chú về Luyện gõ phím

Trò chơi luyện gõ phím chạy hoàn toàn trên trình duyệt (không có API, kỷ lục và lịch sử lưu trong trình duyệt của từng người).

- **Chỉ số:** WPM (ký tự đúng ÷ 5 mỗi phút), WPM thô, CPM, độ chính xác theo lần gõ (lỗi đã sửa vẫn bị tính), số lỗi, độ đều tay, biểu đồ WPM từng giây, các phím hay gõ sai ([engine.ts](src/modules/speed-typing/engine.ts)).
- **8 cấp độ** ([content.ts](src/modules/speed-typing/content.ts)): từ ngắn → từ vựng → câu → số & ký hiệu → câu dài → văn bản trộn → code → siêu tốc; mỗi cấp có tốc độ mục tiêu (20 → 80 WPM) và độ chính xác tối thiểu, có “bóng” chạy đúng tốc độ mục tiêu để đua. Qua cấp mới mở cấp sau.
- **Luyện tự do:** Tiếng Việt / English / Code, theo thời gian (15–120 giây) hoặc số từ (10–100), bật/tắt dấu câu và số.
- **Gõ tiếng Việt (Unikey/EVKey, Telex/VNI):** chữ được chốt đúng/sai khi gõ xong cả từ, vì bộ gõ cho phép thêm dấu thanh ở cuối từ (gõ “chaams” → “chấm”); English/Code chốt theo từng ký tự. Ở từ cuối bài, bấm Enter hoặc dấu cách để nộp.
- Bàn phím ảo sáng phím kế tiếp (kể cả Shift tay đối diện), chặn dán chữ, phím tắt Tab/Esc chơi lại, Enter sang cấp tiếp theo.

## Nhóm Công cụ / Trò chơi

Mỗi mục trong [registry.ts](src/core/tools/registry.ts) có `category: "tool" | "game"`; thanh bên trái và trang chủ tự chia thành hai nhóm **Công cụ** và **Trò chơi**. Link con có thể giới hạn theo vai trò bằng `roles` trong [nav.ts](src/components/shell/nav.ts) (vd. “Quản lý nội dung” chỉ hiện với Biên tập nội dung).

## Ghi chú về Nghe & điền từ

Trò chơi luyện nghe ngoại ngữ, chạy hoàn toàn trên trình duyệt — không có API, không database, phù hợp Vercel Free.

**Dữ liệu**

| Loại | Nơi lưu |
|---|---|
| Bài đã xuất bản | `public/listen-fill-data/manifest.json` + `lessons/<ngôn ngữ>.json` (tải theo nhu cầu) |
| MP3 đã xuất bản | `public/listen-fill-data/audio/<ngôn ngữ>/<id>.mp3` (chỉ tải khi người chơi bấm phát) |
| Bản nháp + MP3 đang soạn | IndexedDB của trình duyệt người biên tập (chưa phải đã lên website) |
| XP, tiến độ, thành tích | localStorage của từng người chơi |

Schema (có `schemaVersion`) ở [types/lesson.ts](src/modules/listen-fill/types/lesson.ts), kiểm tra bằng Zod ở [validation.ts](src/modules/listen-fill/services/validation.ts). Dữ liệu mẫu: 10 bài English, 5 bài 日本語, 5 bài 中文 (đánh dấu `"demo": true`, dùng giọng đọc trình duyệt, không có MP3 giả).

**Chơi:** 4 chế độ — Missing Word, Missing Phrase, Full Sentence, Dictation (ngoài bộ câu hỏi biên soạn, mọi bài đều tự sinh được 4 chế độ từ transcript; tiếng Nhật/Trung tách từ bằng `Intl.Segmenter`). Âm thanh ưu tiên MP3 → giọng đọc trình duyệt (Web Speech API, đọc danh sách giọng thật của máy) → thông báo nếu không phát được. Tốc độ 0.75x–1.5x, nghe lại, đếm số lần nghe. Chấm đáp án: bỏ khoảng trắng thừa, không phân biệt hoa/thường, bỏ dấu câu (tuỳ câu hỏi), chấp nhận nhiều đáp án khai báo (vd. *I'll / I will*), **không** tự công nhận đáp án gần đúng. XP: đủ điểm khi đúng, một nửa nếu xem gợi ý, thưởng chuỗi đúng.

**Thêm bài nghe mới:** Quản lý nội dung → Tạo bài mới → nhập transcript → bấm từ để tạo câu điền từ (Shift + bấm để chọn cụm) hoặc “Tự sinh” → Lưu nháp → Chơi thử.
**Thêm MP3:** trong form bài (mục Âm thanh) hoặc Import → “Nhập nhiều file MP3” (tên file = ID bài, vd. `hotel-001.mp3`). Với bài nhiều câu, nhập thời điểm bắt đầu/kết thúc cho từng câu hỏi.
**Import/Export:** JSON (một bài, mảng bài hoặc `{ "lessons": [...] }`) có xem trước, báo lỗi theo trường và theo dòng, chọn ghi đè / bỏ qua bài trùng ID. Export JSON theo lựa chọn / ngôn ngữ / cấp độ / chủ đề, và gói ZIP xuất bản.
**Xuất bản lên Vercel:** Export → *Xuất gói đầy đủ* → giải nén vào `public/listen-fill-data/` → `npm run dev` kiểm tra → commit & push → Vercel deploy lại.

**Giới hạn:** bản nháp nằm trong một trình duyệt (chưa có đồng bộ nhiều người biên tập); giọng đọc trình duyệt khác nhau theo máy, có máy không có giọng tiếng Nhật/Trung; MP3 lớn làm gói deploy nặng (nén 64–128 kbps); XP lưu theo trình duyệt, chưa có bảng xếp hạng chung.
