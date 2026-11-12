## 1. Quy trình 5 bước

1. **Tải file mẫu** ở phần *File mẫu* phía trên (chọn đúng dạng bạn cần), đặt tên theo module: `booking.openapi.yaml`, `coupon.openapi.yaml`…
2. **Sửa** tên module, địa chỉ API và các endpoint (xem mục 3). Xóa các endpoint ví dụ không cần.
3. **Import:** Admin → *API Reference* → chọn dự án và phiên bản → mục *Import / Export OpenAPI*.
4. **Chọn cách import** (mục 4) rồi bấm *Import*. Nếu file sai, hệ thống báo lý do ngay phía dưới nút.
5. **Kiểm tra** trên trang docs: `/docs/<slug-dự-án>/api/<phiên-bản>` (xem mục 6).

## 2. Các dạng file được hỗ trợ

| Dạng file | Đuôi file | Nhận biết ở dòng đầu | Dùng khi |
|---|---|---|---|
| **OpenAPI 3.0 / 3.1 (YAML)** | `.yaml`, `.yml` | `openapi: 3.0.3` | Tự viết file mới. Dễ đọc nhất, **nên dùng**. |
| **OpenAPI 3.0 / 3.1 (JSON)** | `.json` | `"openapi": "3.0.3"` | Công cụ của bạn xuất ra JSON (Swagger UI, Postman, Laravel…). |
| **Swagger 2.0 (YAML hoặc JSON)** | `.yaml`, `.yml`, `.json` | `swagger: "2.0"` | Hệ thống cũ vẫn xuất Swagger 2.0. |

Giới hạn chung: mặc định tối đa **20MB** và **5000 endpoint** mỗi file (cấu hình bằng biến môi trường `OPENAPI_MAX_MB`, `OPENAPI_MAX_ENDPOINTS`; trình duyệt tự nén file trước khi gửi), mỗi file có ít nhất một endpoint, mọi `$ref` phải trỏ **trong cùng file**.

Swagger 2.0 được đọc đầy đủ: tham số `in: body` thành *Request body*, `in: formData` (kể cả `type: file`) thành form hoặc upload, `consumes/produces` thành kiểu nội dung, `host + basePath + schemes` thành Base URL.

## 3. Điền gì ở đâu thì hiện ra đâu

| Trong file | Hiện trên trang docs |
|---|---|
| `info.title` | Tiêu đề đầu trang API |
| `servers[].url` (Swagger 2.0: `host` + `basePath`) | **Base URL**, và địa chỉ trong ví dụ cURL/JS/PHP/Python |
| `tags: [Tên nhóm]` | **Nhóm** trong sidebar. Cùng tag = cùng nhóm |
| `summary` | Tiêu đề của endpoint |
| `description` | Phần mô tả (hỗ trợ Markdown: `**đậm**`, danh sách `- ...`, `` `code` ``) |
| `operationId` | Mốc neo `#...` trên URL; **không được trùng** trong file |
| `parameters` | Bảng tham số (path / query / header) |
| `requestBody` (Swagger 2.0: `in: body` / `formData`) | Phần "Request body" và body trong ví dụ code |
| `responses` | Danh sách response kèm mã trạng thái và ví dụ |
| `security: []` | Endpoint **công khai** (không yêu cầu đăng nhập) |
| `deprecated: true` | Nhãn **Deprecated** |
| `info.version`, `x-version` (ở tag hoặc endpoint) | **Phiên bản**: hiện trong dropdown phiên bản đầu sidebar (mục 9) |
| `x-removed: true` | Nhãn **Đã gỡ**: endpoint vẫn hiện để FE biết mà xóa lời gọi |
| `x-changes: ["..."]` | Ghi chú thay đổi viết tay, hiện trước danh sách thay đổi tự phát hiện |

## 4. Các cách import

| Cách | Khi nào dùng |
|---|---|
| **Thêm mới và cập nhật endpoint trùng** *(mặc định)* | Thêm module mới, hoặc sửa module đã có rồi import lại. Giữ nguyên endpoint khác. Endpoint trùng **Method + Path**: nếu nội dung khác thì tạo **phiên bản mới** (bản cũ được lưu, thay đổi được liệt kê tự động); nếu giống hệt thì **không đổi**. Slug, nhóm, thứ tự, trạng thái hiển thị và ví dụ code viết tay giữ nguyên. |
| **Chỉ thêm endpoint mới** | Muốn chắc chắn không ghi đè gì đã có. Endpoint trùng bị bỏ qua. |
| **Thay thế toàn bộ** | Làm lại cả phiên bản từ đầu. **Xóa sạch mọi nhóm, endpoint, schema đang có** (có hỏi xác nhận). |

Gợi ý: mỗi module một file riêng, import lần lượt bằng cách mặc định. Muốn sửa module nào thì sửa file đó rồi import lại; import lại cùng một file không tạo bản trùng. Nhóm được khớp theo `tag`, nên các file cùng tag sẽ gộp vào cùng một nhóm.
Endpoint bạn **xóa khỏi file** sẽ không tự biến mất khỏi docs. Muốn báo FE ngừng dùng thì giữ endpoint trong file và thêm `x-removed: true` (mục 9); muốn xóa hẳn khỏi docs thì xóa tay trong Admin.
File chỉ cần chứa những endpoint **mới hoặc đã đổi**; không cần gửi lại cả module.

## 5. Quy tắc quan trọng

- **Một module = một `tag`.** Dùng cùng một tên tag cho mọi endpoint của module đó (ví dụ `Đặt phòng`).
- **`operationId` duy nhất**, chỉ chữ và số, không dấu cách: `createBooking`, `listBookings`.
- **Path bắt đầu bằng `/`**, tham số đường dẫn viết `{id}` và phải khai báo trong `parameters` với `in: path` và `required: true`.
- **Mỗi endpoint cần ít nhất một response** (ví dụ `'200'`). Mã trạng thái luôn đặt trong dấu nháy.
- **Luôn có ví dụ (`example`)** cho request body và response chính. Đây là phần người đọc dùng nhiều nhất.
- Đừng ghi **mật khẩu, token hay key thật** vào ví dụ.
- Hệ thống nhận diện endpoint bằng cặp **METHOD + PATH**. Đổi path = coi là endpoint mới.
- Thụt lề YAML bằng **dấu cách** (không dùng Tab), mỗi cấp 2 dấu cách.

## 6. Sau khi import, kiểm tra thế nào

1. Mở `/docs/<slug-dự-án>/api/<phiên-bản>`: thấy đủ nhóm và số endpoint.
2. Mở một nhóm, kiểm tra từng endpoint: tham số, ví dụ code, response.
3. Nếu sai một vài chỗ nhỏ, sửa trực tiếp trong Admin → API Reference → bấm vào endpoint. Nếu sai nhiều, sửa file rồi import lại.

## 7. Lỗi thường gặp

| Thông báo / hiện tượng | Nguyên nhân và cách sửa |
|---|---|
| *JSON/YAML không hợp lệ* | Thụt lề sai hoặc dùng Tab; hoặc JSON thiếu dấu phẩy/ngoặc. |
| *OpenAPI không hợp lệ: …* | Thiếu trường bắt buộc (`info.title`, `info.version`, `responses`…) hoặc trùng `operationId`. Câu báo lỗi chỉ ra vị trí. |
| *Chỉ hỗ trợ OpenAPI 3.0/3.1 hoặc Swagger 2.0* | Dòng đầu phải là `openapi: 3.0.3` hoặc `swagger: "2.0"`. |
| *Không hỗ trợ $ref ngoài tài liệu* | Đưa phần được trỏ vào cùng file (`components` / `definitions`). |
| *Tài liệu không chứa endpoint nào* | Chưa có mục `paths:` hoặc `paths` rỗng. |
| *File vượt quá …MB* hoặc *Sai định dạng* | Tăng `OPENAPI_MAX_MB` (tối đa 100) hoặc tách file theo module; chỉ nhận `.json`, `.yaml`, `.yml`. |
| Endpoint nằm trong nhóm "General" | Quên khai báo `tags`. |
| Ví dụ code dùng địa chỉ sai | Sửa Base URL rồi import lại, và xóa server cũ ở Admin → API Reference nếu còn dòng giả. |
| Swagger 2.0 mất request body | Body phải khai báo là tham số `in: body` hoặc `in: formData` (xem file mẫu Swagger 2.0). |
| Mất chỉnh sửa tay sau khi import | Bạn đã chọn *Thay thế toàn bộ*. Dùng cách mặc định. |

## 8. Muốn tự động sinh file từ code Laravel?

Có thể dùng các gói sinh OpenAPI từ route/controller (ví dụ `dedoc/scramble`), rồi import file xuất ra bằng cách mặc định. Cách này chưa được kiểm thử với dự án của bạn; hãy xem lại mô tả và ví dụ sau khi sinh, vì tên nhóm và mô tả tự động thường cần chỉnh cho dễ đọc.

## 9. Module, phiên bản và nhãn thay đổi (FE nhìn là biết)

Không cần tạo nhóm theo ngày ("API ngày 5/11") nữa. Mỗi lần import, hệ thống tự:

1. **Nhận module** theo `tag` của endpoint. Endpoint đã có giữ nguyên module của nó; endpoint mới vào module theo tag (chưa có thì tạo).
2. **Nhận phiên bản** theo thứ tự ưu tiên: `x-version` của endpoint → `x-version` của tag (khai báo ở mục `tags:` đầu file) → `info.version`.
3. **So sánh nội dung** với bản đang có (cùng METHOD + PATH) và xếp vào một trường hợp:

| Trường hợp | Khi nào | Hiển thị |
|---|---|---|
| **Mới** | Endpoint chưa có. (Lần nạp đầu tiên của một phiên bản API trống thì không gắn nhãn.) | Nhãn xanh lá **Mới** |
| **Cập nhật** | Nội dung khác bản đang có | Nhãn xanh dương **Cập nhật**, khung "Thay đổi trong vX so với vY"; bản cũ vẫn xem được (chọn version cũ trong dropdown) |
| **Breaking** | Thay đổi có thể làm code FE đang chạy bị lỗi (xem bảng dưới) | Thêm nhãn đỏ **Breaking**, dòng thay đổi tô đỏ |
| **Deprecated** | Thêm `deprecated: true` | Nhãn vàng **Deprecated** (luôn hiện) |
| **Đã gỡ** | Thêm `x-removed: true` | Nhãn đỏ **Đã gỡ**, path gạch ngang, ẩn "Try it" |
| **Dùng lại** | Bỏ `x-removed` khỏi endpoint đã gỡ | **Cập nhật** với ghi chú "Endpoint được dùng lại" |
| **Không đổi** | Nội dung giống hệt | Giữ nguyên, không tạo phiên bản |

**Tự tăng phiên bản:** nếu nội dung đổi mà version trong file đã được dùng cho endpoint đó (quên tăng `info.version`) hoặc thấp hơn version hiện có, hệ thống tự đặt bản vá kế tiếp: `1.2.0` → `1.2.1`.

**Thay đổi được tự phát hiện** (không cần viết tay):

| Loại | Breaking? |
|---|---|
| Request: thêm field / tham số **bắt buộc**; field chuyển thành bắt buộc; bỏ giá trị enum; thêm request body | Có |
| Request: thêm field / tham số không bắt buộc; bỏ field / tham số | Không |
| Response: **bỏ field**, đổi kiểu, field có thể là `null`, thêm giá trị enum, bỏ hẳn body | Có |
| Response: thêm field, thêm mã response | Không |
| Bắt buộc đăng nhập, đổi kiểu xác thực, cần thêm quyền | Có |
| Đổi tiêu đề, mô tả, ví dụ | Không |

**Trên trang docs** (giống trang docs của Next.js, Stripe):

- **Dropdown phiên bản** đầu sidebar: *Latest · v2.0.0*, *Version 1 · v1.0.0*… (mỗi số version chính một mục, tự sinh từ các lần import). Chọn version nào thì **toàn bộ** sidebar, trang module và trang tổng quan hiện đúng như ở version đó: endpoint thêm sau bị ẩn, endpoint đã đổi hiện nội dung cũ, có dòng báo "Bạn đang xem Version 1 … Xem bản mới nhất". Link trong docs giữ nguyên version đang chọn (`?v=1.0.0`), gửi link cho FE là mở đúng version.
- **Nhãn** (sidebar, trang module, tổng quan) đánh dấu thay đổi **của version chính đang xem**: ở *Latest · v2.0.0* thấy những gì mới / đổi trong Version 2. *Deprecated* và *Đã gỡ* luôn hiện. Dòng module và nhóm lớn có số đếm **"4 mới · 27 sửa · 11 !"**; bộ lọc **Trạng thái → Có thay đổi ở bản này** lọc nhanh.
- **Mỗi endpoint:** nhãn, dòng **"Thêm ở v1.0.0 · Cập nhật ở v2.0.0"**, khung **"Thay đổi trong v2.0.0 so với v1.0.0"**, và dòng **"Các phiên bản: v2.0.0 · v1.0.0"** để chuyển nhanh sang đúng endpoint đó ở version khác.
- **Changelog** (sidebar → *Changelog*): mỗi version một mục, chia *Breaking → Đã gỡ → Deprecated → Thêm mới → Thay đổi*, lọc được theo module.
- **Kết quả import** liệt kê từng endpoint mới / cập nhật kèm phiên bản và danh sách thay đổi.

Xem bộ mẫu **MAU-PHIEN-BAN-1 → 5** ở phần *Bộ mẫu phiên bản* phía trên: import lần lượt để thấy đủ các trường hợp.
