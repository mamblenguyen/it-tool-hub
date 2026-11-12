# Thêm một công cụ mới vào Hub

Ví dụ: công cụ "Quản lý tài sản" với khóa `assets`.

## 1. Khai báo công cụ

Thêm một mục vào `TOOLS` trong [src/core/tools/registry.ts](../src/core/tools/registry.ts):

```ts
{
  key: "assets",
  name: "Tài sản",
  description: "Theo dõi thiết bị, bàn giao và bảo hành.",
  href: "/assets",
  icon: Laptop,                     // icon từ lucide-react
  accent: "bg-orange-500/10 text-orange-600 dark:text-orange-300",
  category: "tool",                 // "tool" (công cụ) hoặc "game" (trò chơi)
  roles: [                          // từ cao xuống thấp; vai trò đầu tiên = vai trò của Super Admin
    { value: "ADMIN", label: "Quản trị", description: "..." },
    { value: "STAFF", label: "Nhân viên", description: "..." },
  ],
  settings: [                       // bắt buộc có (để [] nếu không có cài đặt)
    { key: "ASSETS_MAX_ITEMS", kind: "int", default: "500", min: 1, max: 10000, label: "Số tài sản tối đa" },
    { key: "ASSETS_ALLOW_EXPORT", kind: "bool", default: "true", label: "Cho xuất Excel" },
  ],
},
```

Chỉ với bước này: công cụ xuất hiện ở trang chủ, menu chuyển công cụ, trang phân quyền `/admin/users` (thêm một cột), trang tài khoản và bộ lọc nhật ký. **Không cần sửa database** để cấp quyền (bảng `ToolAccess` lưu `tool`/`role` dạng chuỗi).

**Cài đặt** (`settings`) hiện ở `/admin/tool-settings` cho Super Admin. Kiểu: `int` (có `min`/`max`, `vercelMax` nếu bị giới hạn 4.5MB của Vercel), `bool`, `enum` (có `options`), `text`. Đọc ở server (page / action / route) rồi truyền xuống giao diện:

```ts
import { configBool, configNumber, getToolConfig } from "@/core/tool-settings";
const config = await getToolConfig("assets");          // database → biến môi trường cùng tên → default
const max = configNumber(config, "ASSETS_MAX_ITEMS");
```

Luôn kiểm tra lại giới hạn ở server (action / route), không chỉ ở giao diện.

## 2. Dữ liệu (nếu có)

Tạo `prisma/schema/assets.prisma` với các model của công cụ (đặt tên có tiền tố để không trùng, ví dụ `AssetItem`). Nếu model trỏ tới `User`, thêm quan hệ ngược trong model `User` ở `core.prisma`. Sau đó:

```bash
npx prisma migrate dev --name assets_init
```

Commit cả thư mục `prisma/migrations`; bản Production tự áp migration khi deploy.

## 3. Code và route

- `src/modules/assets/` — logic, Server Actions, component.
- `src/app/(hub)/assets/` — các trang (đặt trong route group `(hub)` để có sidebar trái + thanh trên chung; URL vẫn là `/assets`). Đầu mỗi trang/layout:

```ts
const { user, role } = await requireToolPage("assets", "/assets");
```

- Trong mọi Server Action / Route Handler, kiểm tra lại quyền ở server (không tin giao diện):

```ts
const user = await requireUser();
const role = user.tools.assets;
if (!role) throw new AppError("FORBIDDEN", "...");
```

- Khai báo menu con của tool ở `TOOL_NAV` (và thêm key vào `NAV_ORDER`) trong [src/components/shell/nav.ts](../src/components/shell/nav.ts) — sidebar trái, bảng tìm nhanh Ctrl+K và các lối tắt ở trang chủ tự lấy từ đây.
- Trang con tự bọc nội dung trong `<main className="mx-auto max-w-7xl px-4 py-6 md:px-8">`.
- Ghi nhật ký: `audit(user.id, "asset.create", "AssetItem", id, meta)` và thêm tiền tố `["asset.", "assets"]` vào `TOOL_BY_PREFIX` trong [src/core/audit.ts](../src/core/audit.ts).

## 4. Bảo vệ route

Thêm `"/assets/:path*"` vào `matcher` trong [src/proxy.ts](../src/proxy.ts) (chuyển người chưa đăng nhập tới `/login`), và vào `disallow` của [src/app/robots.ts](../src/app/robots.ts).

## 5. Test

Viết test tích hợp cho quyền (xem mẫu [src/modules/tasks/actions.integration.test.ts](../src/modules/tasks/actions.integration.test.ts)): người không có quyền công cụ bị từ chối, mỗi vai trò làm được đúng việc của mình.
