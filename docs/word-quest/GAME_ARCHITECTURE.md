# 365 Word Quest — Architecture

```
React (components/*)  ── chỉ hiển thị state và gửi hành động ──▶  Engine thuần TypeScript (engine/*)
        │                                                           │  không React, không DOM, có test
        ├─ useBattle: useReducer(battleReducer) + MỘT hẹn giờ chuyển phase
        ├─ WordQuestApp (shell): điều hướng, dựng trận, áp kết quả, tự lưu
        └─ audio-manager (Web Audio, tổng hợp âm thanh)
Bản lưu ── SaveManager (zod, version, migration, backup) ── adapter IndexedDB (trình duyệt) / Memory (test)
Từ điển ── WordChecker (adapter) ── SetDictionary ← public/games/word-quest/dictionary/words.txt (tải khi cần)
```

## Engine

| Module | Trách nhiệm |
|---|---|
| `rng.ts` | Bộ sinh số có seed (mulberry32) — trận tái lập được, test được. |
| `dictionary.ts` | `WordChecker`, `SetDictionary`, tìm từ ghép được từ các ô, `tilesFor` (chọn ô cho một từ), tải từ điển. |
| `word-engine.ts` | Tạo / thay / xáo bảng (đảm bảo chơi được), chọn / bỏ chọn ô, kiểm tra từ, hiệu ứng ô (khoá, vỡ, nhiễm độc), luật màn. |
| `damage-engine.ts` | `calculateDamage(input): DamageResult` và đòn của quái. |
| `status-engine.ts` | Mọi hiệu ứng trạng thái: áp (kháng / miễn nhiễm), mất lượt, tác động cuối lượt, thanh tẩy. |
| `gem-engine.ts` | Ngọc sinh ra từ từ dài, hiệu ứng khi dùng. |
| `potion-engine.ts` | Kiểm tra và áp bình thuốc. |
| `treasure-engine.ts` | Gộp hiệu ứng 3 vật phẩm đang trang bị thành `Loadout`. |
| `enemy-engine.ts` | Tạo quái theo cấp / hạng, AI có tính quyết định (luật ưu tiên + cooldown + vòng xoay), phase boss. |
| `battle-engine.ts` | Máy trạng thái của trận (reducer thuần). |
| `campaign-engine.ts` | Mở khoá chương / trận, tiến độ. |
| `progression-engine.ts` | Chỉ số theo cấp, EXP, phần thưởng (không lặp), rương, trang bị, cửa hàng, thành tích, sổ từ vựng. |
| `modes.ts` | Chế độ phụ: chỉ định nghĩa cách tạo đối thủ / thưởng, dùng lại Battle / Word Engine. |
| `balance.ts` | Mô phỏng người chơi trung bình đi hết chiến dịch (dùng trong test cân bằng). |

## Máy trạng thái trận và chống race condition

- `battleReducer(state, action, dict)` thuần: cùng state + action → cùng kết quả.
- Mỗi lần đổi phase `seq` tăng 1. Phase tự động chỉ chuyển bằng `ADVANCE { seq }` khớp `seq` hiện tại → hẹn giờ cũ, gửi đúp, re-render đều vô hại.
- Hành động người chơi chỉ nhận ở `PLAYER_TURN`; trận kết thúc thì mọi hành động bị bỏ qua.
- Hành động của quái được tính **một lần** khi vào `ENEMY_TURN` → không thể phản công hai lần.
- `useBattle` là nơi duy nhất có `setTimeout` cho luật trận (một hẹn giờ cho mỗi phase, huỷ khi phase đổi / unmount). Không có setTimeout rải rác điều khiển luật chơi trong component.

## Lưu trữ

- `save-schema.ts`: cấu trúc có `version` (hiện tại v2), kiểm tra bằng zod, migration v1 → v2.
- `save-manager.ts`: kiểm tra trước khi ghi (không ghi đè bản tốt bằng dữ liệu hỏng), sao lưu bản trước mỗi lần ghi, khôi phục từ bản sao khi bản chính hỏng, ghi tuần tự, reset (giữ bản cũ làm bản sao), xuất / nhập JSON.
- `indexeddb.ts`: database `word-quest`, store `saves`, khoá `slot:<userId>:main` / `:backup`; dự phòng bộ nhớ tạm (và cảnh báo) khi trình duyệt chặn IndexedDB.
- Không lưu trạng thái animation / trận đang dở (chỉ lưu sau khi trận kết thúc).
- Tự lưu: sau mỗi trận, sau khi nhận thưởng / mở rương, khi đổi trang bị / mua đồ / cài đặt / đánh dấu từ.

## Chế độ phụ (mở rộng)

`MODES` trong `modes.ts`: Arena, Daily Word Challenge, Word Master, Boss Rush, Endless Battle. Thêm chế độ mới = hàm tạo đối thủ (trả `Encounter`) + mục trong `MODES` (+ nhánh trong `WordQuestApp.startBattle`), không nhân bản Battle Engine. Hai chế độ trong danh sách tham khảo của đặc tả mang tên riêng của trò chơi khác nên **không dùng tên đó**; chúng chưa được làm (xem "Chưa hoàn thành" trong TEST_PLAN.md).

## Hiệu năng / Vercel

- Không backend gameplay, không API trả phí, không Server Action cho lượt đánh. Server chỉ kiểm tra quyền khi mở trang.
- Từ điển (~1.6 MB, ~445 KB nén) và nghĩa (26 file theo chữ cái) là file tĩnh, tải khi cần, trình duyệt cache.
- Hình ảnh là SVG inline (không tải file), âm thanh tổng hợp (không file).
- Chế độ "Giảm bớt" hiệu ứng và tôn trọng `prefers-reduced-motion`.
- Tài nguyên tĩnh đặt ở `/games/word-quest/` (ngoài route `/word-quest`) để proxy đăng nhập không chạy cho từng file tĩnh.
