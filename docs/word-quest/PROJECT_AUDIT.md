# 365 Word Quest — Project audit (IT Tool Hub)

Kết quả đọc dự án trước khi tích hợp game. Mục tiêu: dùng lại kiến trúc sẵn có, không đổi framework, không thêm thư viện.

| Hạng mục | Hiện trạng dự án | Quyết định cho 365 Word Quest |
|---|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript 6 (`strict`) | Giữ nguyên. Không tạo dự án mới. |
| Router | App Router: `src/app/(hub)/<tool>/` cho mỗi tool, `layout.tsx` gọi `requireToolPage()` | Route **`/word-quest`** (`src/app/(hub)/word-quest/`) theo quy ước có sẵn, thay cho `/games/word-quest` gợi ý trong đặc tả (đặc tả cho phép ưu tiên quy ước dự án). |
| Package manager | npm (`package-lock.json`) | Không đổi, **không cài thêm package nào**. |
| Styling | Tailwind CSS 4 + vài component `src/components/ui` | Tailwind + **một CSS Module** (`word-quest.module.css`) cho animation riêng của game. Không đổi CSS chung. |
| Component dùng chung | `Button`, `Badge`, `Input`, `Select`… (`src/components/ui`) | Game có bộ component riêng (phong cách sách phép), dùng `Badge` của Hub cho thẻ trang chủ. |
| Đăng ký tool | `src/core/tools/registry.ts` (`TOOLS`, `category: "tool" | "game"`), menu `src/components/shell/nav.ts`, danh sách route cần đăng nhập `src/proxy.ts` | Thêm mục `word-quest` (nhóm **Trò chơi**, vai trò `PLAYER`), menu "Chơi ngay", matcher proxy. Thêm 2 trường tuỳ chọn `thumbnail`, `badge` vào `ToolDefinition` (hiển thị trên thẻ trang chủ). |
| Phân quyền | Bảng `ToolAccess` (tool/role dạng chuỗi), Super Admin nhận vai trò đầu tiên | Không cần migration. Super Admin cấp quyền ở `/admin/users`. |
| Lưu dữ liệu hiện có | PostgreSQL (Prisma) cho dữ liệu nghiệp vụ; trò chơi khác dùng `UserToolData` (đồng bộ theo tài khoản) | Theo đặc tả: **IndexedDB** trên trình duyệt, khoá tách theo `userId` của Hub. Không có backend gameplay, không Server Action cho lượt đánh. |
| Test | Vitest (`src/**/*.test.ts`), smoke HTTP (`scripts/smoke-http.mts`), CI GitHub Actions | Test engine + render cạnh code (`src/modules/word-quest/**/*.test.ts`), thêm kiểm tra vào smoke test. |
| Triển khai | Vercel (CI xanh mới deploy), VPS tuỳ chọn | Game là trang tĩnh + JS phía client. Từ điển là file tĩnh trong `public/games/word-quest/` (đặt ngoài route `/word-quest` để proxy không chặn file tĩnh). |

## Cấu trúc đã tạo

```
src/app/(hub)/word-quest/layout.tsx, page.tsx      route (kiểm tra quyền, truyền userId)
src/modules/word-quest/
  types.ts, config.ts, i18n.ts, learning.ts
  data/       gems, treasures, enemies, campaign, achievements
  engine/     rng, dictionary, word-, damage-, status-, gem-, potion-, treasure-, enemy-, battle-,
              campaign-, progression-engine, modes, balance (mô phỏng cân bằng)
  storage/    save-schema (zod + migration), save-manager (backup), indexeddb (adapter)
  audio/      audio-manager (Web Audio)
  components/ WordQuestApp (shell), menus, BattleScreen, useBattle, results, collection, WordMaster, art, ui, CSS module
public/games/word-quest/  dictionary/ (words.txt, definitions/a-z.json, meta.json, LICENSE-WordNet.txt), thumbnail.svg
scripts/word-quest/build-dictionary.mjs   dựng lại từ điển từ nguồn
```

## File hiện có đã chỉnh sửa

- `src/core/tools/registry.ts` — mục `word-quest`; trường `thumbnail`, `badge`.
- `src/components/shell/nav.ts` — menu và thứ tự.
- `src/proxy.ts` — `/word-quest/:path*` cần đăng nhập.
- `src/app/(hub)/page.tsx` — thẻ trang chủ hiển thị thumbnail / nhãn trạng thái (cho mọi tool có khai báo).
- `src/core/actions/hub.integration.test.ts` — Super Admin có thêm vai trò ở tool mới.
- `scripts/smoke-http.mts` — kiểm tra route và tài nguyên tĩnh của game.
