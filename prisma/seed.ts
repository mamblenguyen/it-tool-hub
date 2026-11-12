import "dotenv/config";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseUrl, pgConfig } from "../src/core/db-config";

const db = new PrismaClient({ adapter: new PrismaPg({ ...pgConfig(databaseUrl()), max: 5 }) });

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, o: object) => Promise<Buffer>;
async function hash(pw: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

const GETTING_STARTED = `# Bắt đầu nhanh

Chào mừng bạn đến với **Acme API**. Trang này hướng dẫn gửi request đầu tiên trong vài phút.

> [!NOTE]
> Tất cả request đều dùng HTTPS và trả về JSON.

## Lấy API key

Đăng nhập vào dashboard, mở mục **Settings → API keys** và tạo một khóa mới. Hãy lưu khóa ở biến môi trường, không commit vào mã nguồn.

## Gửi request đầu tiên

\`\`\`bash
curl https://api.example.com/v1/users \\
  -H "Authorization: Bearer $API_KEY"
\`\`\`

\`\`\`javascript
const res = await fetch("https://api.example.com/v1/users", {
  headers: { Authorization: \`Bearer \${process.env.API_KEY}\` },
});
console.log(await res.json());
\`\`\`

## Giới hạn tốc độ

| Gói | Request / phút | Burst |
| --- | --- | --- |
| Free | 60 | 10 |
| Pro | 600 | 100 |

> [!WARNING]
> Vượt giới hạn sẽ nhận mã lỗi \`429\`. Hãy retry với exponential backoff.

Xem thêm [xác thực](/docs/docs/authentication) và [xử lý lỗi](/docs/docs/errors).
`;

const AUTH = `# Xác thực

Mọi request cần header \`Authorization\` dạng Bearer token.

## Bearer token

\`\`\`http
GET /v1/users HTTP/1.1
Authorization: Bearer sk_live_xxx
\`\`\`

## Phạm vi quyền (scopes)

| Scope | Mô tả |
| --- | --- |
| \`users:read\` | Đọc danh sách người dùng |
| \`users:write\` | Tạo, sửa, xóa người dùng |

> [!TIP]
> Dùng khóa riêng cho từng môi trường để thu hồi dễ dàng.

### Xoay khóa

Tạo khóa mới, triển khai, sau đó thu hồi khóa cũ.
`;

const ERRORS = `# Xử lý lỗi

API dùng mã HTTP chuẩn. Body lỗi luôn có dạng:

\`\`\`json
{ "error": { "code": "invalid_request", "message": "Thiếu trường email" } }
\`\`\`

Danh sách đầy đủ xem ở [Error catalog](/docs/docs/api/v1/errors).

## Retry

Chỉ retry với \`429\` và \`5xx\`.
`;

const PAGINATION = `# Phân trang

Các endpoint danh sách dùng cursor pagination.

## Tham số

- \`limit\`: số phần tử (1–100, mặc định 20)
- \`cursor\`: giá trị \`next_cursor\` của trang trước

\`\`\`python
import requests

cursor = None
while True:
    r = requests.get("https://api.example.com/v1/users", params={"limit": 50, "cursor": cursor})
    data = r.json()
    for user in data["data"]:
        print(user["email"])
    cursor = data.get("next_cursor")
    if not cursor:
        break
\`\`\`
`;

const WEBHOOKS = `# Webhooks

Nhận thông báo sự kiện qua HTTP POST. Mỗi request có header \`X-Signature\` (HMAC-SHA256).

## Xác minh chữ ký

\`\`\`php
<?php
$expected = hash_hmac('sha256', $payload, $secret);
if (!hash_equals($expected, $signature)) {
    http_response_code(401);
    exit;
}
\`\`\`
`;

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!12345";
  const passwordHash = await hash(password);

  // Demo accounts covering every kind of access: Super Admin, several tools, a single tool.
  const users: { email: string; name: string; systemRole: "SUPER_ADMIN" | "USER"; tools: Record<string, string> }[] = [
    { email: "admin@example.com", name: "Quản trị viên", systemRole: "SUPER_ADMIN", tools: {} },
    { email: "editor@example.com", name: "Biên tập viên", systemRole: "USER", tools: { docs: "EDITOR", tasks: "MEMBER", voice: "USER" } },
    { email: "reviewer@example.com", name: "Người duyệt", systemRole: "USER", tools: { docs: "REVIEWER" } },
    { email: "manager@example.com", name: "Trưởng nhóm", systemRole: "USER", tools: { tasks: "MANAGER", voice: "USER" } },
    { email: "member@example.com", name: "Nhân viên", systemRole: "USER", tools: { tasks: "MEMBER" } },
  ];
  for (const { tools, ...u } of users) {
    const created = await db.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, passwordHash } });
    for (const [tool, role] of Object.entries(tools)) {
      await db.toolAccess.upsert({ where: { userId_tool: { userId: created.id, tool } }, update: {}, create: { userId: created.id, tool, role } });
    }
  }
  const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@example.com" } });

  const space = await db.space.upsert({
    where: { slug: "docs" },
    update: {},
    create: { slug: "docs", title: "Acme API", description: "Tài liệu dành cho nhà phát triển Acme API", isPublic: true },
  });

  const cat = async (slug: string, title: string, position: number, parentId?: string) =>
    db.category.upsert({
      where: { spaceId_slug: { spaceId: space.id, slug } },
      update: {},
      create: { spaceId: space.id, slug, title, position, parentId },
    });
  const start = await cat("getting-started", "Bắt đầu", 0);
  const guides = await cat("guides", "Hướng dẫn", 1);
  const advanced = await cat("advanced", "Nâng cao", 0, guides.id);

  const docs = [
    { slug: "quickstart", title: "Bắt đầu nhanh", categoryId: start.id, position: 0, content: GETTING_STARTED, tags: ["quickstart", "curl"], status: "PUBLISHED" as const, summary: "Gửi request đầu tiên trong vài phút" },
    { slug: "authentication", title: "Xác thực", categoryId: start.id, position: 1, content: AUTH, tags: ["auth", "bearer", "scopes"], status: "PUBLISHED" as const, summary: "Bearer token và phạm vi quyền" },
    { slug: "errors", title: "Xử lý lỗi", categoryId: guides.id, position: 0, content: ERRORS, tags: ["errors", "retry"], status: "PUBLISHED" as const, summary: "Mã lỗi và chiến lược retry" },
    { slug: "pagination", title: "Phân trang", categoryId: guides.id, position: 1, content: PAGINATION, tags: ["pagination", "cursor"], status: "PUBLISHED" as const, summary: "Cursor pagination cho endpoint danh sách" },
    { slug: "webhooks", title: "Webhooks", categoryId: advanced.id, position: 0, content: WEBHOOKS, tags: ["webhook", "hmac"], status: "PUBLISHED" as const, summary: "Nhận sự kiện và xác minh chữ ký" },
    { slug: "upcoming-features", title: "Tính năng sắp ra mắt", categoryId: advanced.id, position: 1, content: "# Sắp ra mắt\n\nBản nháp nội bộ.", tags: ["roadmap"], status: "DRAFT" as const, summary: null },
    { slug: "legacy-sdk", title: "SDK cũ (đã lưu trữ)", categoryId: advanced.id, position: 2, content: "# SDK cũ\n\nKhông còn được hỗ trợ.", tags: ["sdk"], status: "ARCHIVED" as const, summary: null },
  ];
  for (const d of docs) {
    const exists = await db.document.findUnique({ where: { spaceId_slug: { spaceId: space.id, slug: d.slug } } });
    if (exists) continue;
    const doc = await db.document.create({
      data: { ...d, spaceId: space.id, authorId: admin.id, publishedAt: d.status === "PUBLISHED" ? new Date() : null, seoDescription: d.summary },
    });
    await db.documentVersion.create({
      data: { documentId: doc.id, version: 1, title: doc.title, summary: doc.summary, content: doc.content, note: "Seed", createdById: admin.id },
    });
  }

  await db.navItem.deleteMany({ where: { spaceId: space.id } });
  await db.navItem.createMany({
    data: [
      { spaceId: space.id, location: "HEADER", label: "Tài liệu", url: "/docs/docs/quickstart", position: 0 },
      { spaceId: space.id, location: "HEADER", label: "API Reference", url: "/docs/docs/api", position: 1 },
      { spaceId: space.id, location: "FOOTER", label: "Trạng thái hệ thống", url: "https://status.example.com", position: 0 },
    ],
  });

  // ----- project members, an internal project and a document under review -----
  const editor = await db.user.findUniqueOrThrow({ where: { email: "editor@example.com" } });
  const reviewer = await db.user.findUniqueOrThrow({ where: { email: "reviewer@example.com" } });
  for (const [userId, role] of [[editor.id, "EDITOR"], [reviewer.id, "REVIEWER"]] as const) {
    await db.spaceMember.upsert({ where: { spaceId_userId: { spaceId: space.id, userId } }, update: {}, create: { spaceId: space.id, userId, role } });
  }

  const reviewDoc = await db.document.findUnique({ where: { spaceId_slug: { spaceId: space.id, slug: "rate-limits" } } });
  if (!reviewDoc) {
    const content = [
      "# Giới hạn tốc độ",
      "",
      "Mỗi API key được gọi tối đa **60 request/phút**.",
      "",
      "> [!NOTE]",
      "> Header `X-RateLimit-Remaining` cho biết số lần gọi còn lại.",
      "",
    ].join("\n");
    const d = await db.document.create({
      data: { spaceId: space.id, categoryId: guides.id, slug: "rate-limits", title: "Giới hạn tốc độ", summary: "Quy định rate limit", content, status: "IN_REVIEW", tags: ["rate-limit"], position: 5, authorId: editor.id },
    });
    await db.documentVersion.create({ data: { documentId: d.id, version: 1, title: d.title, summary: d.summary, content, note: "Bản đầu", createdById: editor.id } });
    await db.reviewEvent.create({ data: { documentId: d.id, userId: editor.id, kind: "SUBMITTED", body: "Nhờ anh/chị kiểm tra số liệu rate limit.", version: 1 } });
  }

  const internal = await db.space.upsert({
    where: { slug: "payments" },
    update: {},
    create: { slug: "payments", title: "Payments API (nội bộ)", description: "Tài liệu nội bộ của dịch vụ thanh toán — chỉ thành viên dự án xem được.", isPublic: false, position: 1 },
  });
  await db.spaceMember.upsert({ where: { spaceId_userId: { spaceId: internal.id, userId: editor.id } }, update: {}, create: { spaceId: internal.id, userId: editor.id, role: "EDITOR" } });
  if (!(await db.document.findUnique({ where: { spaceId_slug: { spaceId: internal.id, slug: "overview" } } }))) {
    const content = [
      "# Tổng quan Payments API",
      "",
      "Tài liệu **nội bộ**. Không chia sẻ ra ngoài.",
      "",
      "## Luồng thanh toán",
      "",
      "1. Tạo đơn",
      "2. Gọi `POST /charges`",
      "3. Nhận webhook",
      "",
    ].join("\n");
    const d = await db.document.create({
      data: { spaceId: internal.id, slug: "overview", title: "Tổng quan", summary: "Luồng thanh toán", content, status: "PUBLISHED", publishedAt: new Date(), tags: ["payments"], authorId: editor.id },
    });
    await db.documentVersion.create({ data: { documentId: d.id, version: 1, title: d.title, summary: d.summary, content, note: "Seed", createdById: editor.id } });
  }
  const payV1 = await db.apiVersion.upsert({ where: { spaceId_label: { spaceId: internal.id, label: "v1" } }, update: {}, create: { spaceId: internal.id, label: "v1", isDefault: true } });
  if ((await db.apiGroup.count({ where: { versionId: payV1.id } })) === 0) {
    const g = await db.apiGroup.create({ data: { versionId: payV1.id, slug: "charges", title: "Charges", description: "Tạo và tra cứu giao dịch." } });
    await db.endpoint.create({
      data: {
        groupId: g.id, slug: "create-charge", operationId: "createCharge", method: "POST", path: "/charges", summary: "Tạo giao dịch", authRequired: true, authScheme: "bearerAuth",
        requestContentType: "application/json", requestBodyExample: { amount: 1000, currency: "VND" },
        responses: { create: [{ statusCode: 201, description: "Đã tạo", contentType: "application/json", example: { id: "ch_1", status: "pending" } }] },
      },
    });
  }

  // ----- API reference -----
  const v1 = await db.apiVersion.upsert({
    where: { spaceId_label: { spaceId: space.id, label: "v1" } },
    update: {},
    create: { spaceId: space.id, label: "v1", title: "Acme API v1", isDefault: true, position: 0 },
  });
  await db.apiVersion.upsert({
    where: { spaceId_label: { spaceId: space.id, label: "v0" } },
    update: {},
    create: { spaceId: space.id, label: "v0", title: "Acme API v0 (legacy)", deprecated: true, position: 1 },
  });
  await db.apiServer.upsert({
    where: { spaceId_url: { spaceId: space.id, url: "https://api.example.com/v1" } },
    update: {},
    create: { spaceId: space.id, url: "https://api.example.com/v1", description: "Production" },
  });

  const hasEndpoints = (await db.endpoint.count({ where: { group: { versionId: v1.id } } })) > 0;
  if (!hasEndpoints) {
    const userSchema = {
      type: "object",
      required: ["id", "email"],
      properties: {
        id: { type: "string", example: "usr_123" },
        email: { type: "string", format: "email", example: "ada@example.com" },
        name: { type: "string", example: "Ada Lovelace" },
        created_at: { type: "string", format: "date-time" },
      },
    };
    await db.apiSchema.upsert({
      where: { versionId_name: { versionId: v1.id, name: "User" } },
      update: {},
      create: { versionId: v1.id, name: "User", description: "Người dùng của hệ thống", schema: userSchema },
    });
    const users = await db.apiGroup.create({ data: { versionId: v1.id, slug: "users", title: "Users", description: "Quản lý người dùng.", position: 0 } });
    const projects = await db.apiGroup.create({ data: { versionId: v1.id, slug: "projects", title: "Projects", description: "Quản lý dự án.", position: 1 } });

    const userExample = { id: "usr_123", email: "ada@example.com", name: "Ada Lovelace", created_at: "2026-01-01T00:00:00Z" };
    const err = (code: string, message: string) => ({ error: { code, message } });

    await db.endpoint.create({
      data: {
        groupId: users.id, slug: "list-users", operationId: "listUsers", method: "GET", path: "/users", summary: "Danh sách người dùng",
        description: "Trả về danh sách người dùng theo cursor pagination.", authRequired: true, authScheme: "bearerAuth", requiredScopes: ["users:read"], tags: ["users"], position: 0,
        parameters: { create: [
          { location: "QUERY", name: "limit", type: "integer", required: false, description: "Số phần tử (1–100)", example: "20", position: 0 },
          { location: "QUERY", name: "cursor", type: "string", required: false, description: "Cursor của trang trước", position: 1 },
        ] },
        responses: { create: [
          { statusCode: 200, description: "Thành công", contentType: "application/json", schema: { type: "object", properties: { data: { type: "array", items: userSchema }, next_cursor: { type: "string", nullable: true } } }, example: { data: [userExample], next_cursor: null } },
          { statusCode: 401, description: "Thiếu hoặc sai API key", contentType: "application/json", example: err("unauthorized", "Invalid API key") },
        ] },
      },
    });
    await db.endpoint.create({
      data: {
        groupId: users.id, slug: "get-user", operationId: "getUser", method: "GET", path: "/users/{id}", summary: "Lấy một người dùng",
        authRequired: true, authScheme: "bearerAuth", requiredScopes: ["users:read"], tags: ["users"], position: 1,
        parameters: { create: [{ location: "PATH", name: "id", type: "string", required: true, description: "ID người dùng", example: "usr_123", position: 0 }] },
        responses: { create: [
          { statusCode: 200, description: "Thành công", contentType: "application/json", schema: userSchema, example: userExample },
          { statusCode: 404, description: "Không tìm thấy", contentType: "application/json", example: err("not_found", "User not found") },
        ] },
      },
    });
    await db.endpoint.create({
      data: {
        groupId: users.id, slug: "create-user", operationId: "createUser", method: "POST", path: "/users", summary: "Tạo người dùng",
        description: "Tạo người dùng mới. Email phải là duy nhất.", authRequired: true, authScheme: "bearerAuth", requiredScopes: ["users:write"], tags: ["users"], position: 2,
        requestContentType: "application/json",
        requestBodySchema: { type: "object", required: ["email"], properties: { email: { type: "string", format: "email" }, name: { type: "string" } } },
        requestBodyExample: { email: "ada@example.com", name: "Ada Lovelace" },
        parameters: { create: [{ location: "HEADER", name: "Idempotency-Key", type: "string", required: false, description: "Khóa chống tạo trùng", position: 0 }] },
        responses: { create: [
          { statusCode: 201, description: "Đã tạo", contentType: "application/json", schema: userSchema, example: userExample },
          { statusCode: 409, description: "Email đã tồn tại", contentType: "application/json", example: err("conflict", "Email already exists") },
          { statusCode: 422, description: "Dữ liệu không hợp lệ", contentType: "application/json", example: err("invalid_request", "email is required") },
        ] },
      },
    });
    await db.endpoint.create({
      data: {
        groupId: users.id, slug: "delete-user", operationId: "deleteUser", method: "DELETE", path: "/users/{id}", summary: "Xóa người dùng",
        authRequired: true, authScheme: "bearerAuth", requiredScopes: ["users:write"], tags: ["users"], position: 3,
        parameters: { create: [{ location: "PATH", name: "id", type: "string", required: true, example: "usr_123", position: 0 }] },
        responses: { create: [{ statusCode: 204, description: "Đã xóa" }] },
      },
    });
    await db.endpoint.create({
      data: {
        groupId: projects.id, slug: "list-projects", operationId: "listProjects", method: "GET", path: "/projects", summary: "Danh sách dự án",
        authRequired: true, authScheme: "bearerAuth", requiredScopes: ["projects:read"], tags: ["projects"], position: 0,
        parameters: { create: [{ location: "QUERY", name: "status", type: "string", required: false, description: "active | archived", example: "active", position: 0 }] },
        responses: { create: [{ statusCode: 200, description: "Thành công", contentType: "application/json", example: { data: [{ id: "prj_1", name: "Website" }] } }] },
      },
    });
    await db.endpoint.create({
      data: {
        groupId: projects.id, slug: "legacy-projects-search", method: "GET", path: "/projects/search", summary: "Tìm dự án (cũ)",
        authRequired: true, authScheme: "bearerAuth", deprecated: true, deprecatedNote: "Dùng GET /projects?status= thay thế. Sẽ gỡ bỏ vào 2027-01-01.", position: 1,
        parameters: { create: [{ location: "QUERY", name: "q", type: "string", required: true, example: "web", position: 0 }] },
        responses: { create: [{ statusCode: 200, description: "Thành công" }] },
      },
    });
  }

  const errors = [
    { code: "unauthorized", httpStatus: 401, title: "Chưa xác thực", description: "API key thiếu hoặc không hợp lệ.", resolution: "Kiểm tra header Authorization." },
    { code: "forbidden", httpStatus: 403, title: "Không đủ quyền", description: "Khóa không có scope cần thiết.", resolution: "Cấp thêm scope cho khóa." },
    { code: "not_found", httpStatus: 404, title: "Không tìm thấy", description: "Tài nguyên không tồn tại.", resolution: "Kiểm tra ID." },
    { code: "conflict", httpStatus: 409, title: "Xung đột", description: "Tài nguyên đã tồn tại.", resolution: "Dùng Idempotency-Key hoặc đổi giá trị trùng." },
    { code: "invalid_request", httpStatus: 422, title: "Dữ liệu không hợp lệ", description: "Thiếu hoặc sai trường.", resolution: "Đối chiếu schema request." },
    { code: "rate_limited", httpStatus: 429, title: "Vượt giới hạn", description: "Gửi quá nhiều request.", resolution: "Retry với exponential backoff." },
  ];
  for (const e of errors) {
    await db.errorCode.upsert({ where: { spaceId_code: { spaceId: space.id, code: e.code } }, update: {}, create: { ...e, spaceId: space.id } });
  }

  await seedTasks();

  console.log(`Seed OK. Users: ${users.map((u) => u.email).join(", ")} / password: ${password}`);
}

/** Demo data for the "Công việc" tool. Skipped when tasks already exist. */
async function seedTasks() {
  if ((await db.task.count()) > 0) return;
  const byEmail = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email } })).id;
  const manager = await byEmail("manager@example.com");
  const member = await byEmail("member@example.com");
  const editor = await byEmail("editor@example.com");
  const day = (offset: number) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + offset);
    return d;
  };

  const portal = await db.taskProject.create({
    data: {
      name: "Ra mắt cổng nội bộ",
      description: "Gom các công cụ nội bộ về một nơi, dùng chung tài khoản.",
      ownerId: manager,
      members: { create: [{ userId: manager, state: "APPROVED" }, { userId: member, state: "APPROVED" }, { userId: editor, state: "PENDING" }] },
    },
  });
  const marketing = await db.taskProject.create({ data: { name: "Chiến dịch Marketing Q1", status: "PLANNING", ownerId: manager, members: { create: [{ userId: manager, state: "APPROVED" }] } } });

  const tasks = [
    { title: "Tối ưu quy trình onboarding nhân sự", topic: "Ops", status: "DONE", priority: "MEDIUM", assigneeId: member, ownerId: manager, startDate: day(-10), endDate: day(-3), dueDate: day(-3) },
    { title: "Build dashboard sales performance", topic: "Product", status: "REVIEW", priority: "HIGH", assigneeId: member, ownerId: member, startDate: day(-5), endDate: day(2), dueDate: day(2) },
    { title: "Review proposal khách hàng WhitePeak", topic: "Sales", status: "IN_PROGRESS", priority: "CRITICAL", assigneeId: manager, ownerId: manager, startDate: day(-2), endDate: day(1), dueDate: day(1) },
    { title: "Hoàn thành roadmap product v2", topic: "Product", status: "TODO", priority: "MEDIUM", assigneeId: editor, ownerId: manager, startDate: day(3), endDate: day(12), dueDate: day(12) },
    { title: "Thiết kế landing page cho chiến dịch", topic: "Marketing", status: "TODO", priority: "LOW", assigneeId: null, ownerId: manager, dueDate: day(-1) },
  ] as const;
  for (const [i, t] of tasks.entries()) {
    await db.task.create({
      data: {
        ...t,
        // every task belongs to a project
        projectId: t.topic === "Marketing" ? marketing.id : portal.id,
        tags: [t.topic],
        position: i,
        description: i === 1 ? "Số liệu lấy từ CRM, cập nhật hằng ngày." : "",
        members: { create: [{ userId: t.ownerId, state: "APPROVED" }, ...(t.assigneeId && t.assigneeId !== t.ownerId ? [{ userId: t.assigneeId, state: "APPROVED" as const }] : [])] },
      },
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
