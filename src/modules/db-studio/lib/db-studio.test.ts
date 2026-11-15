import { describe, expect, it } from "vitest";
import { computeConnections, computeErdLayout, toMermaidErd } from "./erd-layout";
import { autoDetectFieldSpec, exportAsCsv, exportAsJson, exportAsSqlInsert, generateMockRows, generateRelationalMockData } from "./mock-generator";
import { toPrismaSchema, toSqlDdl, toTypeScriptTypes, toZodSchemas } from "./schema-converter";
import { parsePrismaSchema, parseSqlDdl, SAMPLE_SCHEMAS } from "./schema-parser";

describe("schema parser", () => {
  it("parses SQL DDL with tables, primary keys, and foreign keys", () => {
    const model = parseSqlDdl(SAMPLE_SCHEMAS.ecommerce);
    expect(model.tables.length).toBe(5);

    const users = model.tables.find((t) => t.name === "users")!;
    expect(users).toBeDefined();
    expect(users.columns.find((c) => c.name === "id")?.isPrimary).toBe(true);
    expect(users.columns.find((c) => c.name === "email")?.isUnique).toBe(true);

    const products = model.tables.find((t) => t.name === "products")!;
    const categoryFk = products.columns.find((c) => c.name === "category_id")!;
    expect(categoryFk.isForeignKey).toBe(true);
    expect(categoryFk.foreignTable).toBe("categories");

    expect(model.relations.length).toBeGreaterThanOrEqual(4);
  });

  it("parses Prisma schemas with models and relations", () => {
    const prismaSample = `
model User {
  id        Int      @id @default(autoincrement())
  email     String   @unique
  posts     Post[]
}

model Post {
  id        Int      @id @default(autoincrement())
  title     String
  authorId  Int
  author    User     @relation(fields: [authorId], references: [id])
}
`;
    const model = parsePrismaSchema(prismaSample);
    expect(model.tables.length).toBe(2);

    const post = model.tables.find((t) => t.name === "Post")!;
    expect(post.columns.find((c) => c.name === "id")?.isPrimary).toBe(true);
    expect(model.relations.length).toBe(1);
    expect(model.relations[0].sourceTable).toBe("Post");
    expect(model.relations[0].targetTable).toBe("User");
  });
});

describe("erd layout & graph computations", () => {
  it("computes non-overlapping table coordinates and connections", () => {
    const model = parseSqlDdl(SAMPLE_SCHEMAS.blog);
    const layout = computeErdLayout(model, {}, 1200);
    expect(layout.length).toBe(model.tables.length);

    for (const t of layout) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.width).toBe(240);
      expect(t.height).toBeGreaterThan(50);
    }

    const connections = computeConnections(model.relations, layout);
    expect(connections.length).toBe(model.relations.length);
    for (const conn of connections) {
      expect(conn.path).toMatch(/^M \d+ \d+ C/);
    }
  });

  it("exports valid Mermaid ERD diagram string", () => {
    const model = parseSqlDdl(SAMPLE_SCHEMAS.tasks);
    const mermaid = toMermaidErd(model);
    expect(mermaid).toContain("erDiagram");
    expect(mermaid).toContain("workspaces");
    expect(mermaid).toContain("projects");
  });
});

describe("schema converters", () => {
  const model = parseSqlDdl(SAMPLE_SCHEMAS.tasks);

  it("converts to Prisma Schema", () => {
    const prisma = toPrismaSchema(model);
    expect(prisma).toContain("model Workspaces {");
    expect(prisma).toContain("model Tasks {");
    expect(prisma).toContain("@id");
  });

  it("converts to SQL DDL across dialects", () => {
    const pg = toSqlDdl(model, "postgres");
    expect(pg).toContain("CREATE TABLE tasks (");
    expect(pg).toContain("PRIMARY KEY");

    const sqlite = toSqlDdl(model, "sqlite");
    expect(sqlite).toContain("CREATE TABLE tasks (");
  });

  it("converts to TypeScript interfaces and Zod schemas", () => {
    const ts = toTypeScriptTypes(model);
    expect(ts).toContain("export interface Tasks {");
    expect(ts).toContain("title: string;");

    const zod = toZodSchemas(model);
    expect(zod).toContain('import { z } from "zod";');
    expect(zod).toContain("export const TasksSchema = z.object({");
  });
});

describe("mock data generator", () => {
  it("automatically detects field specifications from a table", () => {
    const model = parseSqlDdl(SAMPLE_SCHEMAS.ecommerce);
    const userTable = model.tables.find((t) => t.name === "users")!;
    const specs = autoDetectFieldSpec(userTable);

    expect(specs.find((s) => s.name === "id")?.type).toBe("id");
    expect(specs.find((s) => s.name === "email")?.type).toBe("email");
    expect(specs.find((s) => s.name === "phone")?.type).toBe("phone_vn");
  });

  it("generates mock rows and exports to SQL, JSON, CSV", () => {
    const model = parseSqlDdl(SAMPLE_SCHEMAS.ecommerce);
    const userTable = model.tables.find((t) => t.name === "users")!;
    const specs = autoDetectFieldSpec(userTable);

    const rows = generateMockRows(specs, 5);
    expect(rows.length).toBe(5);
    expect(rows[0].email).toContain("@");

    const sql = exportAsSqlInsert("users", specs, rows);
    expect(sql).toContain("INSERT INTO users (");
    expect(sql).toContain("VALUES");

    const json = exportAsJson(rows);
    expect(JSON.parse(json)).toHaveLength(5);

    const csv = exportAsCsv(specs, rows);
    expect(csv.split("\n")).toHaveLength(6); // header + 5 rows
  });
});

describe("mock data type detection", () => {
  const prisma = `
enum Role {
  ADMIN
  EDITOR
  VIEWER
}

model User {
  id           String    @id @default(cuid())
  email        String    @unique
  name         String
  passwordHash String
  role         Role      @default(VIEWER)
  active       Boolean   @default(true)
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  sessions     Session[]
}

model Session {
  id        String   @id @default(cuid())
  tokenHash String   @unique
  userId    String
  ip        String?
  userAgent String?
  createdAt DateTime @default(now())
  expiresAt DateTime
  user      User     @relation(fields: [userId], references: [id])
}

model Category {
  id          String     @id @default(cuid())
  spaceId     String
  parentId    String?
  slug        String
  title       String
  description String?
  position    Int        @default(0)
  collapsed   Boolean    @default(false)
  tags        Json
  parent      Category?  @relation("tree", fields: [parentId], references: [id])
}
`;
  const model = parsePrismaSchema(prisma);
  const typeOf = (table: string, col: string) =>
    autoDetectFieldSpec(model.tables.find((t) => t.name === table)!, model).find((s) => s.name === col)?.type;

  it("keeps Prisma enum fields as columns with their values", () => {
    const role = model.tables.find((t) => t.name === "User")!.columns.find((c) => c.name === "role");
    expect(role?.enumValues).toEqual(["ADMIN", "EDITOR", "VIEWER"]);
    expect(typeOf("User", "role")).toBe("role");
  });

  it("detects types from column type first, then the name", () => {
    expect(typeOf("User", "id")).toBe("cuid");
    expect(typeOf("User", "passwordHash")).toBe("password_hash");
    expect(typeOf("User", "name")).toBe("name_vi");
    expect(typeOf("User", "active")).toBe("boolean");
    expect(typeOf("User", "createdAt")).toBe("created_at");
    expect(typeOf("User", "updatedAt")).toBe("updated_at");
    expect(typeOf("Session", "tokenHash")).toBe("token");
    expect(typeOf("Session", "userId")).toBe("cuid");
    expect(typeOf("Session", "ip")).toBe("ip");
    expect(typeOf("Session", "userAgent")).toBe("user_agent");
    expect(typeOf("Session", "expiresAt")).toBe("date_future");
    expect(typeOf("Category", "slug")).toBe("slug");
    expect(typeOf("Category", "title")).toBe("title");
    expect(typeOf("Category", "description")).toBe("sentence");
    expect(typeOf("Category", "position")).toBe("sequence");
    expect(typeOf("Category", "tags")).toBe("json_array");
  });

  it("generates consistent rows (updatedAt ≥ createdAt, email from name)", () => {
    const specs = autoDetectFieldSpec(model.tables.find((t) => t.name === "User")!, model);
    for (const row of generateMockRows(specs, 30)) {
      expect(Date.parse(row.updatedAt as string)).toBeGreaterThanOrEqual(Date.parse(row.createdAt as string));
      expect(row.passwordHash as string).toMatch(/^\$2b\$10\$/);
      expect(["ADMIN", "EDITOR", "VIEWER"]).toContain(row.role);
      expect(row.email as string).toMatch(/^[a-z.]+\d+@/);
    }
  });

  it("links foreign keys to generated parent rows", () => {
    const data = generateRelationalMockData(model, 10);
    const users = data.find((d) => d.table === "User")!.rows.map((r) => r.id);
    for (const s of data.find((d) => d.table === "Session")!.rows) expect(users).toContain(s.userId);
    const cats = data.find((d) => d.table === "Category")!.rows;
    const ids = cats.map((c) => c.id);
    for (const c of cats) if (c.parentId !== null) expect(ids).toContain(c.parentId);
  });

  it("reads SQL ENUM / CHECK IN values", () => {
    const m = parseSqlDdl(
      "CREATE TABLE orders (id INT PRIMARY KEY, status VARCHAR(20) CHECK (status IN ('NEW','PAID')), price DECIMAL(10,2), note TEXT);"
    );
    const t = m.tables[0];
    expect(t.columns.find((c) => c.name === "status")?.enumValues).toEqual(["NEW", "PAID"]);
    const specs = autoDetectFieldSpec(t, m);
    expect(specs.find((s) => s.name === "price")?.type).toBe("price_vnd");
    expect(specs.find((s) => s.name === "note")?.type).toBe("sentence");
  });
});
