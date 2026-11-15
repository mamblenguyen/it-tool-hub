import { describe, expect, it } from "vitest";
import { detectSchemaFormat, parseSqlDdl } from "./schema-parser";

/* Shapes produced by `php artisan schema:dump` (mysqldump / pg_dump / sqlite .schema) */

const MYSQL_DUMP = `/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!50503 SET NAMES utf8mb4 */;
DROP TABLE IF EXISTS \`users\`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
CREATE TABLE \`users\` (
  \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
  \`name\` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  \`email\` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  \`role\` enum('admin','editor','user') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'user',
  \`email_verified_at\` timestamp NULL DEFAULT NULL,
  \`is_active\` tinyint(1) NOT NULL DEFAULT '1',
  \`remember_token\` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  \`created_at\` timestamp NULL DEFAULT NULL,
  \`updated_at\` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`users_email_unique\` (\`email\`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE \`posts\` (
  \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
  \`user_id\` bigint unsigned NOT NULL,
  \`title\` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  \`body\` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  \`price\` decimal(10,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (\`id\`),
  KEY \`posts_user_id_foreign\` (\`user_id\`),
  CONSTRAINT \`posts_user_id_foreign\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO \`migrations\` VALUES (1,'0001_01_01_000000_create_users_table',1);
`;

const PG_DUMP = `SET statement_timeout = 0;
CREATE TABLE public.users (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    role character varying(255) DEFAULT 'user'::character varying NOT NULL,
    created_at timestamp(0) without time zone,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['admin'::character varying, 'user'::character varying])::text[])))
);
CREATE SEQUENCE public.users_id_seq START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
CREATE TABLE public.posts (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    meta jsonb
);
ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.posts
    ADD CONSTRAINT posts_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.posts
    ADD CONSTRAINT posts_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
`;

const SQLITE_DUMP = `CREATE TABLE IF NOT EXISTS "migrations"("id" integer primary key autoincrement not null, "migration" varchar not null, "batch" integer not null);
CREATE TABLE IF NOT EXISTS "users"("id" integer primary key autoincrement not null, "name" varchar not null, "status" varchar check("status" in ('draft', 'published')) not null default 'draft');
CREATE TABLE IF NOT EXISTS "comments"("id" integer primary key autoincrement not null, "user_id" integer not null, "content" text not null, foreign key("user_id") references "users"("id") on delete cascade);
`;

const table = (sql: string, name: string) => parseSqlDdl(sql).tables.find((t) => t.name === name)!;

describe("SQL dump parsing (Laravel schema:dump)", () => {
  it("parses a MySQL dump: backticks, KEY lines, ENGINE options, enum()", () => {
    const model = parseSqlDdl(MYSQL_DUMP);
    expect(model.tables.map((t) => t.name)).toEqual(["users", "posts"]);
    const users = table(MYSQL_DUMP, "users");
    expect(users.columns.map((c) => c.name)).toEqual([
      "id", "name", "email", "role", "email_verified_at", "is_active", "remember_token", "created_at", "updated_at",
    ]);
    expect(users.columns.find((c) => c.name === "id")).toMatchObject({ type: "BIGINT", isPrimary: true });
    expect(users.columns.find((c) => c.name === "email")?.isUnique).toBe(true);
    expect(users.columns.find((c) => c.name === "role")?.enumValues).toEqual(["admin", "editor", "user"]);
    expect(users.columns.find((c) => c.name === "is_active")?.type).toBe("TINYINT(1)");
    expect(model.relations).toEqual([
      expect.objectContaining({ sourceTable: "posts", sourceColumn: "user_id", targetTable: "users", targetColumn: "id" }),
    ]);
  });

  it("parses a pg_dump: schema prefix, multi-word types, ALTER TABLE keys, CHECK enum", () => {
    const model = parseSqlDdl(PG_DUMP);
    const users = table(PG_DUMP, "users");
    expect(users.columns.map((c) => c.name)).toEqual(["id", "name", "role", "created_at"]);
    expect(users.columns.find((c) => c.name === "id")?.isPrimary).toBe(true);
    expect(users.columns.find((c) => c.name === "name")?.type).toBe("VARCHAR(255)");
    expect(users.columns.find((c) => c.name === "created_at")?.type).toBe("TIMESTAMP(0)");
    expect(users.columns.find((c) => c.name === "role")?.enumValues).toEqual(["admin", "user"]);
    expect(model.relations).toHaveLength(1);
    expect(model.relations[0]).toMatchObject({ sourceTable: "posts", targetTable: "users" });
  });

  it("parses a SQLite schema with quoted names and inline CHECK", () => {
    const model = parseSqlDdl(SQLITE_DUMP);
    expect(model.tables.map((t) => t.name)).toEqual(["migrations", "users", "comments"]);
    expect(table(SQLITE_DUMP, "users").columns.find((c) => c.name === "status")?.enumValues).toEqual(["draft", "published"]);
    expect(model.relations[0]).toMatchObject({ sourceTable: "comments", sourceColumn: "user_id", targetTable: "users" });
  });

  it("detects Prisma vs SQL input", () => {
    expect(detectSchemaFormat("model User {\n id Int @id\n}")).toBe("prisma");
    expect(detectSchemaFormat(MYSQL_DUMP)).toBe("sql");
  });
});
