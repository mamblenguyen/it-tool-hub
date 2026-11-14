# 365 Word Quest — Asset spec

Mọi tài nguyên đều **tự thiết kế** cho game này. Không dùng hình ảnh, âm thanh, nhân vật, bản đồ hay tên riêng của trò chơi khác; không dùng emoji làm hình nhân vật.

| Tài nguyên | Cách làm | Vị trí | Tải |
|---|---|---|---|
| Nhân vật chính (pháp sư thủ thư cầm sách phép và bút lông) | SVG inline | `components/art.tsx` → `HeroArt` | Trong bundle (vài KB) |
| 10 đối thủ (mỗi loại một thiết kế; tinh anh có vòng sáng, boss có vương miện) | SVG inline | `EnemyArt` | Trong bundle |
| 7 ngọc, 3 bình thuốc, 18 kiểu biểu tượng vật phẩm (màu riêng từng món) | SVG inline | `GemIcon`, `PotionIcon`, `TreasureIcon` | Trong bundle |
| Biểu tượng trận trên bản đồ (thường / tinh anh / rương / boss) | SVG inline | `NodeIcon` | Trong bundle |
| Phông nền 15 chủ đề (dải màu + bóng cảnh vật: rừng, kệ sách, pha lê, cột đền, lâu đài, đụn cát, mê cung, núi, mây) | SVG inline | `ThemeBackdrop` | Trong bundle |
| Ô chữ (đồng / bạc / vàng / Qu), giấy da, animation (nhún, trúng đòn, lao tới, số sát thương bay, lên cấp, rung khi sai) | CSS Module | `components/word-quest.module.css` | Trong bundle CSS của trang game |
| Âm thanh (chọn, sai, tấn công, chí mạng, trúng đòn, hồi máu, ngọc, thuốc, xáo, thắng, thua, lên cấp) + nhạc nền vòng hợp âm | Tổng hợp bằng Web Audio API | `audio/audio-manager.ts` | Không có file; AudioContext tạo sau thao tác đầu tiên |
| Thumbnail thẻ trang chủ | SVG tĩnh | `public/games/word-quest/thumbnail.svg` | `loading="lazy"` |
| Từ điển (ENABLE) + nghĩa tiếng Anh (WordNet 3.0) + nghĩa tiếng Việt, IPA, ví dụ (Wiktionary tiếng Việt, CC BY-SA 4.0) | Dữ liệu tĩnh, dựng bằng script | `public/games/word-quest/dictionary/` | Tải khi vào trận / mở sổ từ vựng, theo chữ cái |

Chế độ "Giảm bớt" (Cài đặt) và `prefers-reduced-motion` tắt các animation lặp / rung; số sát thương vẫn hiện.

**Giới hạn hiện tại:** hình vẽ là SVG phẳng đơn giản (không phải tranh minh hoạ chi tiết); chưa có nhạc soạn riêng (chỉ vòng hợp âm tổng hợp). Có thể thay bằng tài nguyên chuyên nghiệp mà không đổi engine (chỉ đổi component trong `art.tsx` / `audio-manager.ts`).
