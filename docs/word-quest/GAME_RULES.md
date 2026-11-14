# 365 Word Quest — Game rules

**Nguyên tắc:** 365 Word Quest là trò chơi nguyên bản thuộc thể loại *Word Puzzle RPG*. Phần "cơ chế thể loại" dưới đây là các ý tưởng chung của thể loại (ghép chữ thành từ để tấn công, bảng chữ, ô đặc biệt, vật phẩm, thuốc) — **không sao chép mã, hình ảnh, âm thanh, tên riêng hay số liệu** của trò chơi nào khác. **Mọi con số là thiết kế riêng** của game này (cột "Trạng thái" ghi rõ), cân bằng bằng mô phỏng tự động (`engine/balance.test.ts`). Chưa có bộ dữ liệu đối chiếu với trò chơi nào khác, nên **không** tuyên bố giống bất kỳ trò chơi nào về số liệu.

Mọi thông số nằm ở `src/modules/word-quest/config.ts` và `data/*` — không có số nào hardcode trong giao diện.

## 1. Bảng chữ

| Luật | Trạng thái |
|---|---|
| Bảng 4 × 4 = 16 ô, mỗi ô có ID riêng (không dựa vào chữ, nên nhiều ô cùng chữ không lẫn nhau) | Cơ chế thể loại |
| Chọn ô bất kỳ, **không cần liền kề**; mỗi ô một lần trong một từ; thứ tự chọn = thứ tự chữ | Cơ chế thể loại |
| Bấm lại ô đã chọn để bỏ chọn (các ô khác giữ thứ tự); Xoá để bỏ hết; bàn phím: gõ chữ / Backspace / Enter / Esc | Thiết kế |
| Từ tối thiểu **3 chữ cái**; ô **Qu** tính là 2 chữ | Cơ chế thể loại (độ dài 3: thiết kế) |
| Bậc giá trị chữ: **Bronze 1** (A D E G I L N O R S T U) · **Silver 1.5** (B C F H K M P V W Y) · **Gold 2.25** (J X Z) · **Qu 2.75** | Thiết kế |
| Rút chữ mới theo trọng số gần tần suất tiếng Anh; số nguyên âm giữ trong 4–7; tối đa 3 ô cùng chữ; tối đa 1 ô Qu | Thiết kế |
| Bảng luôn **chơi được**: tạo / xáo / thay ô đều kiểm tra bằng từ điển có ít nhất một từ hợp lệ; nếu đầu lượt không còn từ nào → tự xáo, không mất lượt | Thiết kế |
| **Xáo bảng (Scramble)** thay mọi ô không bị khoá, giữ ngọc, **mất lượt** (quái đánh) | Thiết kế |
| Dùng lại một từ trong cùng trận: chỉ gây **50%** sát thương | Thiết kế |
| Ô bị khoá (Tile Lock) / vỡ (Tile Smash) không chọn được tới khi hết hạn; ô vỡ được thay chữ mới khi hết hạn; ô nhiễm độc (Plague Tile) dùng vào thì người chơi bị độc | Thiết kế |

## 2. Sát thương (`engine/damage-engine.ts`)

```
giá trị từ   = Σ (giá trị ô + giá trị ngọc trên ô)
hệ số độ dài = 1 + 0.35 × (n − 3) + 0.25 × max(0, n − 6)          n = số chữ cái (Qu = 2)
thô          = giá trị từ × hệ số độ dài × Attack × 0.35
thưởng       = thô × Σ(% thưởng: vật phẩm, chữ thưởng, từ dài, đòn mở màn, Diamond +50%, cường hoá +40%, suy giảm −35%)
sau hệ số    = (thô + thưởng) × chí mạng (1.5) × hệ (điểm yếu 1.5 / kháng 0.5) × dùng lại (0.5) × khiên quái (0.6)
cuối         = max(1, làm tròn(sau hệ số − Defense quái × 0.6))
```

- Chí mạng: 5% + vật phẩm + 10% nếu từ ≥ 7 chữ. Số ngẫu nhiên lấy từ bộ sinh có seed (trận tái lập được).
- Hệ của từ: ngọc mạnh nhất trong từ; nếu không có, theo vật phẩm (vd. Ember Glove: từ có F/H/R mang hệ lửa); mặc định vật lý.
- Kết quả trả về đủ: sát thương thô, thưởng, phần trừ phòng thủ, cuối, chí mạng, hệ, danh sách hiệu ứng đã áp dụng.
- Quái đánh: `Attack × sức mạnh kỹ năng × hệ số phase` (± cường hoá / suy giảm của quái, +30% nếu người chơi suy yếu, −40% nếu có khiên) `− Defense người chơi × 0.5`, tối thiểu 1.

## 3. Lượt đấu (`engine/battle-engine.ts`)

`PLAYER_TURN → VALIDATING_WORD → PLAYER_ATTACK → ENEMY_TURN → STATUS_UPDATE → NEXT_TURN → PLAYER_TURN` (+ `VICTORY` / `DEFEAT`).
Từ sai **không mất lượt**. Thuốc dùng trong lượt người chơi, **không mất lượt**. Bị choáng / đóng băng: mất một lượt. Hiệu ứng độc / bỏng / hồi máu tác động cuối mỗi lượt (`STATUS_UPDATE`).

## 4. Hiệu ứng trạng thái (`engine/status-engine.ts`)

Poison, Burn, Freeze, Stun, Power Down, Power Up, Weakness, Life Leech (kỹ năng drain), Shield, Immunity, Regen, Tile Lock, Tile Smash, Plague Tile. Bảng chi tiết (người gây, đối tượng, tác động, kết thúc) ở đầu file `status-engine.ts`. Hiệu ứng trùng loại: lấy thời gian / cường độ lớn hơn (không cộng dồn vô hạn). Miễn nhiễm bẩm sinh của quái và kháng từ vật phẩm được kiểm tra trước khi áp.

## 5. Ngọc (`data/gems.ts`, `engine/gem-engine.ts`) — thiết kế

| Ngọc | Từ tạo ra | +giá trị ô | Hiệu ứng khi dùng |
|---|---|---|---|
| Amethyst | 5 chữ (hoặc 4 chữ với Gem Loupe) | +0.5 | Hồi 8% máu |
| Emerald | 6 chữ | +1 | Độc quái 3 lượt |
| Garnet | 7 chữ | +1.25 | Bỏng quái 2 lượt (hệ lửa) |
| Sapphire | 8 chữ | +1.5 | Đóng băng quái 1 lượt (hệ băng) |
| Ruby | 9 chữ | +2 | Người chơi cường hoá 3 lượt (+40%) |
| Crystal | 10–11 chữ | +2.5 | Thanh tẩy người chơi + bảng, quái choáng 1 lượt |
| Diamond | 12+ chữ | +3 | Từ +50% sát thương, khiên 3 lượt |

## 6. Vật phẩm & thuốc

- 20 vật phẩm (`data/treasures.ts`), 4 độ hiếm, 8 nhóm (tấn công, phòng thủ, hồi máu, tăng sát thương, tăng điểm chữ, chống hiệu ứng, hỗ trợ từ vựng, kỹ năng đặc biệt). **Trang bị tối đa 3** (thiết kế; số ô là cơ chế thể loại phổ biến). Mỗi vật phẩm ghi rõ cách nhận và **được kiểm tra bằng test là thật sự nhận được** ở đúng chương / rương / cửa hàng.
- Thuốc: Health (hồi 40% máu), Power (3 lượt +40%), Purify (xoá hiệu ứng xấu + làm sạch bảng). Không dùng quá số đang có; tối đa 9 mỗi loại; mua bằng vàng ở cửa hàng; nhận thêm khi lên cấp / qua chương / mở rương.

## 7. Cấp độ & phần thưởng (`engine/progression-engine.ts`)

- Chỉ số: HP 60 + 11/cấp, Attack 10 + 1.1/cấp, Defense 2 + 0.5/cấp, tối đa cấp 40.
- EXP lên cấp: `45 × cấp^1.55`. EXP quái: `14 × cấp^1.3 × hạng` (thường 1, tinh anh 2, boss 5). Vàng: `(4 + 2 × cấp) × hạng`.
- Mỗi cấp +1 Health Potion; mỗi 5 cấp thêm +1 Power, +1 Purify.
- Thắng trận chiến dịch **lần đầu**: thưởng đủ + vật phẩm của trận / chương. **Đánh lại**: 50% EXP / vàng, không vật phẩm. Mỗi phần thưởng có khoá (`node:<id>`, `chapter:<id>`) trong bản lưu → không bao giờ nhận hai lần, kể cả sau khi tải lại.
- Chế độ phụ: Arena 60%, Daily 80%, Boss Rush 50%, Endless 40% EXP / vàng; không có vật phẩm.
- Cân bằng (mô phỏng người chơi trung bình, từ 4–5 chữ): trận thường 2–4 lượt, tinh anh 2–6 lượt, boss 4–10 lượt; cấp người chơi luôn cao hơn quái 0–5 cấp; vài boss cuối cần 1–2 bình máu. Các ngưỡng này được test giữ lại khi đổi thông số.

## 8. Từ điển (`engine/dictionary.ts`, `scripts/word-quest/build-dictionary.mjs`)

| | Nguồn | Giấy phép | Dùng cho | Quy mô |
|---|---|---|---|---|
| Danh sách từ | ENABLE (Enhanced North American Benchmark Lexicon) | Public domain | Kiểm tra từ hợp lệ | **170.398 từ** (3–16 chữ, a–z) |
| Nghĩa tiếng Anh | Princeton WordNet 3.0 | WordNet License (kèm `LICENSE-WordNet.txt`) | Nghĩa tiếng Anh, loại từ, chủ đề, tần suất, câu ví dụ tiếng Anh | **54.543 từ** |
| Nghĩa tiếng Việt | Wiktionary tiếng Việt (mục từ tiếng Anh), trích xuất bởi wiktextract / kaikki.org | CC BY-SA 4.0 (kèm `LICENSE-Wiktionary.txt`, ghi nguồn trong game) | Nghĩa tiếng Việt, nhãn loại từ, phiên âm IPA, câu ví dụ kèm bản dịch | **75.257 từ** có nghĩa tiếng Việt; **25.335 từ** có câu ví dụ |

- Phiên bản dữ liệu: `public/games/word-quest/dictionary/meta.json`. Nghĩa / ví dụ tách thành 301 file theo 2 chữ cái đầu (`definitions/<ab>.json`, file lớn nhất ~160 KB nén) và chỉ tải phần cần dùng.
- Hiển thị nghĩa tiếng Việt theo loại từ phổ biến nhất trước (tần suất WordNet), vd. *brave* → tính từ “can đảm” trước danh từ. Câu ví dụ: ưu tiên ví dụ có bản dịch tiếng Việt (Wiktionary), sau đó ví dụ tiếng Anh (WordNet). Không có dữ liệu → ghi “chưa có”, **không dịch máy, không tự bịa**.
- Tra cứu: `Set` trong bộ nhớ (O(1)), không phân biệt hoa / thường, chuẩn hoá NFC; tìm từ ghép được từ bảng theo độ dài (dùng cho gợi ý, kiểm tra bảng chơi được).
- Biến thể từ (số nhiều, chia động từ…): theo chính sách của ENABLE (có sẵn các dạng biến thể).
- Từ điển tải **một lần khi vào trận** (~445 KB nén), không nằm trong bundle JavaScript.
- **Cập nhật:** tải `enable1.txt`, `WNdb-3.0.tar.gz` (giải nén) và `vi-extract.jsonl.gz` (https://kaikki.org/dictionary/downloads/vi/vi-extract.jsonl.gz) rồi chạy
  `node scripts/word-quest/build-dictionary.mjs <enable1.txt> <thư mục dict của WordNet> <vi-extract.jsonl.gz>`, kiểm tra `meta.json`, chạy test, commit `public/games/word-quest/dictionary`.
- Đổi nguồn: cài đặt interface `WordChecker` (adapter) — engine không phụ thuộc nguồn cụ thể.
