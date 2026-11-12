import { describe, expect, it } from "vitest";
import { normalizeGitHubRepoUrl } from "@/modules/project-analyzer/source";
import { buildRelationPath } from "@/app/(hub)/project-analyzer/report/page";
import { analyzeProjectBundle, buildProjectAssessment, buildProjectFunctionCatalog } from "./service";

describe("project analyzer", () => {
  it("normalizes github public repository URLs that include a .git suffix", () => {
    expect(normalizeGitHubRepoUrl("https://github.com/mamblenguyen/QuanLyBenXe.git")).toEqual({
      host: "github.com",
      owner: "mamblenguyen",
      repo: "QuanLyBenXe",
    });
  });

  it("normalizes repo URLs that include branch tree paths and trailing fragments", () => {
    expect(normalizeGitHubRepoUrl("https://github.com/mamblenguyen/QuanLyBenXe/tree/main?tab=readme#readme")).toEqual({
      host: "github.com",
      owner: "mamblenguyen",
      repo: "QuanLyBenXe",
    });
  });

  it("detects framework, API routes, and database schema from a representative project", () => {
    const report = analyzeProjectBundle({
      files: [
        {
          path: "package.json",
          content: JSON.stringify({
            name: "demo-app",
            dependencies: {
              next: "14.2.15",
              react: "18.3.1",
              prisma: "5.15.0",
            },
            devDependencies: {
              typescript: "5.6.3",
            },
          }),
        },
        {
          path: "next.config.js",
          content: "module.exports = { reactStrictMode: true }",
        },
        {
          path: "app/page.tsx",
          content: "export default function Page() { return <main>Hello</main>; }",
        },
        {
          path: "app/api/users/route.ts",
          content: "export async function GET() { return Response.json([{ id: 1, name: 'Ada' }]); }",
        },
        {
          path: "prisma/schema.prisma",
          content: `generator client { provider = "prisma-client-js" }

datasource db { provider = "postgresql" url = env("DATABASE_URL") }

model User {
  id Int @id @default(autoincrement())
  name String
  email String @unique
}`,
        },
        {
          path: ".env",
          content: "DATABASE_URL=postgresql://localhost/test",
        },
      ],
    });

    expect(report.summary.projectName).toBe("demo-app");
    expect(report.technology.frameworks.some((item) => item.name === "Next.js")).toBe(true);
    expect(report.technology.languages.some((item) => item.name === "TypeScript")).toBe(true);
    expect(report.database.tables.some((table) => table.name === "User")).toBe(true);
    expect(report.api.routes.some((route) => route.path === "/api/users" && route.method === "GET")).toBe(true);
    expect(report.warnings.some((warn) => warn.code === "SKIPPED_SECRET_FILES")).toBe(true);
  });

  it("builds an executive summary, compliance checklist, and quality scorecard", () => {
    const report = analyzeProjectBundle({
      files: [
        { path: "package.json", content: JSON.stringify({ name: "quality-demo", dependencies: { next: "14.2.0", react: "18.2.0" }, devDependencies: { typescript: "5.0.0" } }) },
        { path: "app/page.tsx", content: "export default function Page() { return <main>OK</main>; }" },
        { path: "app/api/health/route.ts", content: "export async function GET() { return Response.json({ ok: true }); }" },
        { path: "prisma/schema.prisma", content: `datasource db { provider = "postgresql" }
model User { id Int @id @default(autoincrement()) name String }` },
      ],
    });

    const assessment = buildProjectAssessment(report);

    expect(assessment.executiveSummary.headline.length).toBeGreaterThan(10);
    expect(assessment.quality.overallScore).toBeGreaterThan(0);
    expect(assessment.templateChecklist.some((item) => item.item === "API layer" || item.item === "Database model")).toBe(true);
    expect(assessment.securityScore).toBeGreaterThanOrEqual(0);
  });

  it("lists concrete project functionalities, including CRUD and payment flows", () => {
    const report = analyzeProjectBundle({
      files: [
        { path: "package.json", content: JSON.stringify({ name: "shop-demo", dependencies: { next: "14.2.0", react: "18.2.0" } }) },
        { path: "app/api/products/route.ts", content: "export async function GET() {} export async function POST() {}" },
        { path: "app/api/orders/route.ts", content: "export async function GET() {} export async function POST() {}" },
        { path: "app/api/payments/route.ts", content: "export async function POST() {}" },
        { path: "prisma/schema.prisma", content: `datasource db { provider = "postgresql" }
model Product { id Int @id @default(autoincrement()) name String price Decimal @db.Decimal(10,2) }
model Order { id Int @id @default(autoincrement()) total Decimal @db.Decimal(10,2) status String }
model Payment { id Int @id @default(autoincrement()) amount Decimal @db.Decimal(10,2) status String }` },
      ],
    });

    const catalog = buildProjectFunctionCatalog(report);

    expect(catalog.some((item) => item.module === "Sản phẩm" && item.functions.some((fn) => fn.includes("CRUD sản phẩm")))).toBe(true);
    expect(catalog.some((item) => item.module === "Bán hàng" && item.functions.some((fn) => fn.includes("Tạo đơn hàng")))).toBe(true);
    expect(catalog.some((item) => item.module === "Thanh toán" && item.functions.some((fn) => fn.includes("Xử lý thanh toán") || fn.includes("Yêu cầu thanh toán")))).toBe(true);
  });

  it("parses Laravel API routes and foreign-key relationships from migrations", () => {
    const report = analyzeProjectBundle({
      files: [
        {
          path: "routes/api.php",
          content: `<?php
use Illuminate\\Support\\Facades\\Route;
Route::get('/users', [UserController::class, 'index']);
Route::post('/orders/{id}', [OrderController::class, 'store']);
`,
        },
        {
          path: "database/migrations/2024_01_01_000001_create_users_table.php",
          content: `<?php
Schema::create('users', function (Blueprint $table) {
    $table->id();
    $table->string('name');
    $table->foreignId('role_id')->constrained('roles');
});
`,
        },
        {
          path: "database/migrations/2024_01_01_000002_create_roles_table.php",
          content: `<?php
Schema::create('roles', function (Blueprint $table) {
    $table->id();
    $table->string('name');
});
`,
        },
      ],
    });

    expect(report.api.routes.some((route) => route.path === "/users" && route.method === "GET")).toBe(true);
    expect(report.api.routes.some((route) => route.path === "/orders/{id}" && route.method === "POST")).toBe(true);
    expect(report.database.tables.some((table) => table.name === "users")).toBe(true);
    expect(report.database.relations.some((relation) => relation.includes("roles") || relation.includes("role_id"))).toBe(true);
  });

  it("parses Laravel resource routes and default constrained foreign keys", () => {
    const report = analyzeProjectBundle({
      files: [
        {
          path: "routes/api.php",
          content: `<?php
use Illuminate\\Support\\Facades\\Route;
Route::apiResource('posts', PostController::class);
`,
        },
        {
          path: "app/Http/Controllers/PostController.php",
          content: `<?php
class PostController extends Controller {
    public function index() {}
    public function show($id) {}
}
`,
        },
        {
          path: "database/migrations/2024_01_01_000003_create_posts_table.php",
          content: `<?php
Schema::create('posts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('user_id')->constrained();
    $table->string('title');
});
`,
        },
      ],
    });

    expect(report.api.routes.some((route) => route.path === "/posts" && route.method === "GET")).toBe(true);
    expect(report.api.routes.some((route) => route.path === "/posts/{id}" && route.method === "GET")).toBe(true);
    expect(report.database.relations.some((relation) => relation.includes("posts.user_id") || relation.includes("user_id"))).toBe(true);
  });

  it("respects Laravel route prefixes in grouped routes", () => {
    const report = analyzeProjectBundle({
      files: [
        {
          path: "routes/api.php",
          content: `<?php
use Illuminate\\Support\\Facades\\Route;
Route::prefix('admin')->group(function () {
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
});
`,
        },
      ],
    });

    expect(report.api.routes.some((route) => route.path === "/admin/users" && route.method === "GET")).toBe(true);
    expect(report.api.routes.some((route) => route.path === "/admin/users" && route.method === "POST")).toBe(true);
  });

  it("captures structured Prisma foreign-key relations for ERD output", () => {
    const report = analyzeProjectBundle({
      files: [
        {
          path: "prisma/schema.prisma",
          content: `datasource db { provider = "postgresql" url = env("DATABASE_URL") }

generator client { provider = "prisma-client-js" }

model User {
  id Int @id @default(autoincrement())
  email String @unique
  posts Post[]
}

model Post {
  id Int @id @default(autoincrement())
  title String
  userId Int
  author User @relation(fields: [userId], references: [id])
}`,
        },
      ],
    });

    expect(report.database.erd.some((relation) => relation.fromTable === "Post" && relation.fromColumn === "userId" && relation.toTable === "User" && relation.toColumn === "id")).toBe(true);
  });

  it("builds orthogonal ERD connectors that leave the table bodies clear", () => {
    const path = buildRelationPath({
      from: { x: 160, y: 80, width: 180, height: 120 },
      to: { x: 420, y: 180, width: 180, height: 120 },
    });

    expect(path).toContain("M 340 140");
    expect(path).toContain("L 368 140");
    expect(path).toContain("L 368 240");
    expect(path).toContain("L 420 240");
  });
});
