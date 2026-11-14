# Battleship Multiplayer với Supabase Realtime

Battleship dùng **Supabase Broadcast** làm kênh báo hiệu. Luật chơi, lượt bắn và dữ liệu tàu bí mật vẫn do API Next.js cùng PostgreSQL hiện tại quản lý.

## Cấu hình

1. Tạo một Supabase project.
2. Mở **Project Settings → API Keys** và lấy Project URL, publishable key, secret key.
3. Khai báo ba biến trong `.env` khi chạy local và trong Vercel Project Settings:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
SUPABASE_SECRET_KEY=sb_secret_xxx
```

Không commit `.env`. `SUPABASE_SECRET_KEY` không bao giờ được gửi xuống client.

## Mô hình bảo mật

- Client chỉ đăng ký một topic ngẫu nhiên do API đã xác thực cấp cho người tham gia trận.
- Server phát sự kiện đã lọc bằng HTTP Broadcast; không mở WebSocket từ Vercel Function.
- Broadcast không chứa đội hình tàu, lịch sử bí mật hoặc khóa phòng.
- Khi nhận sự kiện, client tải lại trạng thái đã che dữ liệu từ API Next.js.
- Mỗi thao tác bắn phải được server kiểm tra user, thành viên trận, lượt hiện tại, tọa độ và version/nonce.

Adapter nằm tại `src/modules/battleship/realtime/`. Phòng đấu và API multiplayer sẽ gọi `broadcastMatchEvent()` sau khi transaction database hoàn tất; giao diện gọi `subscribeToMatch()` để nhận tín hiệu cập nhật.
