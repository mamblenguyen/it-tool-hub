# Lịch Desktop (Electron)

Widget lịch âm dương + ghi chú nhắc việc nằm ngay trên màn hình desktop: cửa sổ trong suốt, không viền, có icon dưới khay hệ thống.
App chỉ là "vỏ": toàn bộ giao diện là trang `/calendar-widget` của IT Tool Hub, nên cập nhật web (Vercel) là widget tự có bản mới, không phải build lại `.exe`.

## Chạy thử

```bash
# 1. Chạy web (hoặc dùng bản đã deploy trên Vercel)
npm run dev                     # ở thư mục gốc dự án → http://localhost:3000/calendar-widget

# 2. Chạy widget
cd desktop
npm install
npm start
```

## Dùng bản trên Vercel

Sau khi deploy, đổi địa chỉ một trong ba cách (ưu tiên từ trên xuống):

1. Biến môi trường: `CALENDAR_URL=https://ten-ban.vercel.app/calendar-widget`
2. Tham số: `npm start -- --url=https://ten-ban.vercel.app/calendar-widget`
3. File cấu hình: chuột phải icon khay → **Mở file cấu hình** → sửa `url` → **Tải lại lịch**
   (menu tự mở đúng file, không cần tìm thư mục)

`/calendar-widget` là trang công khai (không cần đăng nhập) vì không chứa dữ liệu riêng: ghi chú lưu ngay trong app.

## Đóng gói file cài `.exe`

```bash
cd desktop
npm run dist        # ra desktop/dist/*.exe (NSIS)
```

Cài xong, bật **Khởi động cùng Windows** trong menu khay (chỉ bật được ở bản đã cài, không bật được khi `npm start`).

## Dùng

- **Kéo** thanh tiêu đề (dòng "Tháng …") để di chuyển; vị trí được nhớ cho lần mở sau.
- **Chuột phải icon khay**: hiện/ẩn, đổi kích thước (Nhỏ/Vừa/Lớn), luôn nổi trên cùng, chế độ chỉ xem (chuột xuyên qua), tự chạy cùng Windows, thoát.
- Nút ⚙ trong lịch: chỉnh độ đậm nền ô lịch, xuất/nhập ghi chú ra file JSON.
- Nút 🔔 trong lịch: bật thông báo. App desktop tự được cấp quyền thông báo; đến giờ nhắc Windows hiện thông báo như app thường.
- Đóng cửa sổ = ẩn xuống khay (vẫn chạy để nhắc việc). Muốn tắt hẳn: menu khay → **Thoát**.

## Chủ đề và theme

Nút ⚙ → chọn **chủ đề**, rồi chọn **theme** trong chủ đề đó. Đổi theme là đổi luôn bảng màu *và* ảnh nền, nhớ lại cho lần mở sau.

| Chủ đề | Theme |
|---|---|
| Hacker (terminal) | Matrix, Cyberpunk, Synthwave, Amber CRT, Aurora, Crimson |
| Vũ trụ | Tinh vân, Thiên hà, Nhật thực, Sao Hoả |
| Thiên nhiên | Rừng sương, Hoàng hôn biển, Núi tuyết, Hoa anh đào |
| Tối giản | Than chì, Giấy (nền sáng), Sóng biển, Pastel (nền sáng) |

- `Hình nền`: bỏ tick thì widget trở lại nền trong suốt (lộ hình nền của máy); ở trang `/calendar` thì thành nền đặc.
- `Đổi cả hình nền màn hình` (chỉ có trong app desktop, Windows): tick thì mỗi lần đổi theme, hình nền **Windows** đổi theo. Bỏ tick (hoặc menu khay → **Khôi phục hình nền màn hình cũ**) để trả lại hình nền cũ; app nhớ hình nền gốc của bạn ở lần đổi đầu tiên.
  Ảnh được vẽ đúng độ phân giải màn hình chính rồi lưu trong thư mục dữ liệu của app, nên các lần sau đổi rất nhanh.
- Ảnh nền nằm ở `public/wallpapers/`; sinh lại bằng `node scripts/calendar/make-wallpaper.mjs [theme]`. Thêm theme: `src/modules/calendar/themes.ts` + `scripts/calendar/make-wallpaper.mjs` (Hacker) hoặc `scripts/calendar/scenes.mjs` (các chủ đề khác).

## Hình nền hacker đi kèm

Widget trong suốt nên đẹp nhất khi đặt lên hình nền tối. Có sẵn ảnh nền cùng phong cách (mưa ký tự, mặt trăng neon, thành phố, sàn lưới 3D):

- Ảnh 4K (3840×2160): `https://<tên-miền>/wallpapers/hacker-calendar-4k.png` hoặc file `public/wallpapers/hacker-calendar-4k.png`. Chuột phải ảnh → **Set as desktop background**.
- Bản vector `public/wallpapers/hacker-calendar.svg` (theme Matrix; mỗi theme khác có `calendar-<theme>.svg` cùng thư mục).
- Sinh lại ảnh: `node scripts/calendar/make-wallpaper.mjs` (ảnh cố định theo seed; sửa script để đổi cảnh).

## Phân loại ghi chú

Mỗi ghi chú có một loại, mỗi loại một màu: **Quan trọng** (đỏ), **Công việc** (vàng), **Thường** (xanh dương), **Cá nhân** (tím), **Hằng ngày** (xanh lá). Việc *Hằng ngày* tự lặp lại mỗi ngày kể từ ngày tạo, tick xong riêng từng ngày. Bấm vào nhãn loại của một ghi chú để đổi loại.

## Giới hạn

- **Không ghim được xuống lớp hình nền** (nằm dưới mọi cửa sổ như Rainmeter): Electron không có API cho việc này trên Windows. Widget là cửa sổ bình thường, tuỳ chọn thêm "luôn nổi trên cùng".
- **Cửa sổ trong suốt không kéo giãn được bằng mép**: đổi kích thước qua menu khay.
- **Ghi chú không đồng bộ giữa app desktop và trình duyệt**: mỗi nơi có kho lưu riêng. Dùng xuất/nhập JSON để chuyển.
- Nhắc việc chỉ chạy khi app đang chạy (nằm ở khay là đủ).
