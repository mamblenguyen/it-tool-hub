# 365 Word Quest — Test plan & status

Chạy: `npm test -- src/modules/word-quest` (77 test) · toàn bộ dự án: `npm test` · HTTP: `npm run build && npm run smoke`.

| Nhóm (đặc tả) | File | Nội dung đã kiểm tra |
|---|---|---|
| Word Engine + Dictionary | `engine/word-engine.test.ts` | Từ điển thật 170k từ (hoa/thường, Qu, dưới 3 chữ); bảng 16 ô ID duy nhất, nguyên âm cân bằng, luôn chơi được; tier & ô Qu; chọn đúng ô theo ID, không liền kề, không chọn trùng, bỏ chọn; ô khoá / vỡ không chọn được; submit từ đúng, từ sai, dưới 3 chữ, Qu tính 2 chữ; thay ô đã dùng + gắn ngọc; gợi ý từ; xáo giữ ô khoá; hiệu ứng ô hết hạn. |
| Damage Engine | `engine/damage-engine.test.ts` | Độ dài (tăng nhanh hơn tuyến tính), giá trị ô, attack & vật phẩm, trừ phòng thủ (tối thiểu 1), ngọc (+giá trị, hệ), chí mạng, điểm yếu / kháng, dùng lại từ, khiên, đòn của quái. |
| Battle Engine | `engine/battle-engine.test.ts` | Trọn một lượt (8 phase), không phản công hai lần (ADVANCE cũ bị bỏ qua), không nhận hành động ngoài lượt, từ sai không mất lượt, thắng (và bỏ qua mọi hành động sau đó), thua, xáo mất lượt / luật cấm xáo, thuốc (không mất lượt, không vượt số lượng), cập nhật hiệu ứng (độc), ngọc Sapphire đóng băng → quái mất lượt, ô nhiễm độc, tính tái lập theo seed. |
| Enemy Engine | `engine/enemy-engine.test.ts` | 10 loại với kỹ năng / điểm yếu / 3 phase, mọi kỹ năng trong AI tồn tại, không hai loại chung vòng xoay; chỉ số theo cấp & hạng; AI có tính quyết định; luật ưu tiên + cooldown; tinh anh khác thường; boss đổi phase đúng ngưỡng, kỹ năng mở phase, không lặp phase. |
| Save Engine | `storage/save-manager.test.ts` | Save, load, reload (manager mới), tách theo tài khoản, sao lưu mỗi lần ghi, từ chối dữ liệu hỏng (giữ bản cũ), khôi phục từ bản sao khi bản chính hỏng, cả hai hỏng → bắt đầu mới + cảnh báo, migration v1 → v2 và ghi lại, từ chối phiên bản mới hơn, reset (giữ bản cũ), xuất / nhập JSON. |
| Campaign | `engine/campaign.test.ts` | 3 Book × 10 chương, mọi chương có ≥ 3 trận chiến + boss cuối, quái hợp lệ, các chương khác nhau; mọi vật phẩm nhận được đúng nơi ghi; mở khoá đúng thứ tự, không mở sai chương, không thưởng trận chưa mở; hoàn thành chương → thưởng một lần, tự trang bị, sang chương mới; không lặp thưởng khi đánh lại / sau khi tải lại / mở rương lần hai; lên cấp + thuốc; trang bị 3 ô (đổi chỗ, không trùng, không trang bị đồ chưa có); thua không thưởng. |
| Cân bằng | `engine/balance.test.ts` | Mô phỏng người chơi trung bình đi hết 30 chương: cấp người chơi bám sát quái; trận thường ngắn & an toàn; tinh anh thắng được không cần thuốc; boss là trận thật (≥ 3 lượt) và thắng được với ≤ 2 bình máu. |
| Học từ (tiếng Việt) | `learning.test.ts` | Dữ liệu thật: nguồn / giấy phép / độ phủ trong `meta.json`; *sea* → “Biển”, IPA, ví dụ “by sea → bằng đường biển”; *brave* xếp tính từ trước; dùng ví dụ WordNet khi Wiktionary không có; từ không có dữ liệu không bị bịa nghĩa; thẻ từ hiển thị đủ nghĩa, IPA, ví dụ, in đậm từ trong câu. |
| Giao diện | `components/screens.render.test.ts` | Mọi màn hình render không lỗi với bản lưu thật: menu (mới / đang chơi), bản đồ, trận (16 ô, hai bên, nút, vật phẩm, phase boss), thắng (lên cấp, vật phẩm), thua, túi đồ, bộ sưu tập, thành tích, sổ từ vựng, mini games, cài đặt, Word Master. |
| Tích hợp Hub (HTTP) | `scripts/smoke-http.mts` | `/word-quest`: chưa đăng nhập → /login, cookie giả → /login, không có quyền → bị từ chối, Super Admin → 200; từ điển, nghĩa, giấy phép WordNet, thumbnail được phục vụ tĩnh; trang chủ hiển thị thẻ game. |

## Chưa kiểm tra tự động / cần kiểm tra tay

- Thao tác thật trên trình duyệt (bấm ô, bàn phím, cảm ứng điện thoại), âm thanh, animation, bố cục trên điện thoại / tablet, IndexedDB thật (test dùng adapter bộ nhớ), Safari.
- Bộ nhớ khi để game chạy lâu (từ điển ~170k chuỗi trong bộ nhớ, ước tính vài chục MB).

## Chưa hoàn thành

- Hai chế độ mini game trong danh sách tham khảo của đặc tả mang tên riêng của trò chơi khác → không dùng tên đó và **chưa làm** (kiến trúc `MODES` cho phép thêm). Đã có: Arena, Daily Word Challenge, Word Master, Boss Rush, Endless Battle.
- Ngôn ngữ giao diện: menu / nút / thông báo chính có Tiếng Việt và English; nhật ký trận, mô tả vật phẩm / chương hiện chỉ có tiếng Việt.
- Khoảng 12% từ có nghĩa tiếng Anh nhưng chưa có nghĩa tiếng Việt, và ~70% từ chưa có câu ví dụ — theo độ phủ của nguồn mở; game ghi rõ “chưa có”, không dịch máy.
- Bản lưu chỉ nằm trên trình duyệt (theo đặc tả: IndexedDB); đổi máy cần Xuất / Nhập bản lưu.
