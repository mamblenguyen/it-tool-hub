import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { databaseUrl } from "@/core/db-config";
import { exportDatabase, restoreDatabase } from "./dump";

// Dùng schema của một database tạm, không đụng database của các test khác.
const name = `hub_backup_test_${Date.now().toString(36)}`;
let admin: Client;
let db: Client;

beforeAll(async () => {
  admin = new Client({ connectionString: databaseUrl() });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(databaseUrl()!);
  url.pathname = `/${name}`;
  db = new Client({ connectionString: url.toString() });
  await db.connect();
  // khóa ngoại vòng tròn, tự tham chiếu, bytea, json, mảng, số lớn
  await db.query(`
    CREATE TABLE "Doc" (id text PRIMARY KEY, current text, parent text, data bytea, meta jsonb, tags text[], big bigint, price numeric, at timestamp(3));
    CREATE TABLE "Version" (id text PRIMARY KEY, doc text NOT NULL REFERENCES "Doc"(id));
    ALTER TABLE "Doc" ADD CONSTRAINT doc_current FOREIGN KEY (current) REFERENCES "Version"(id);
    ALTER TABLE "Doc" ADD CONSTRAINT doc_parent FOREIGN KEY (parent) REFERENCES "Doc"(id);
    CREATE TABLE "Session" (id text PRIMARY KEY);
    CREATE TABLE "ToolSetting" (tool text, key text, value text);
    INSERT INTO "Doc" VALUES ('b', NULL, NULL, '\\x00ff10', '{"a":[1,null]}', '{x,"y z"}', 9007199254740993, 12.3400, '2026-01-02 03:04:05.678');
    INSERT INTO "Doc" (id, parent) VALUES ('a', 'b');
    INSERT INTO "Version" VALUES ('v1', 'b');
    UPDATE "Doc" SET current = 'v1' WHERE id = 'b';
    INSERT INTO "Session" VALUES ('s');
    INSERT INTO "ToolSetting" VALUES ('backup', 'REFRESH_TOKEN', 'x'), ('docs', 'K', 'v');
  `);
});

afterAll(async () => {
  await db?.end();
  await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
  await admin.end();
});

const snapshot = async () => (await db.query('SELECT * FROM "Doc" ORDER BY id')).rows;

describe("xuất và khôi phục database", () => {
  it("khôi phục đúng nguyên dữ liệu, kể cả khóa ngoại vòng tròn", async () => {
    const before = await snapshot();
    const backup = await exportDatabase(db);
    expect(Object.keys(backup.tables)).toEqual(["Doc", "ToolSetting", "Version"]);
    expect(backup.tables.ToolSetting).not.toContain("REFRESH_TOKEN");

    await db.query('UPDATE "Doc" SET current = NULL; DELETE FROM "Version"; DELETE FROM "Doc"');
    expect(await restoreDatabase(db, backup)).toEqual({ Doc: 2, ToolSetting: 1, Version: 1 });
    expect(await snapshot()).toEqual(before);
    await expect(db.query(`INSERT INTO "Version" VALUES ('v2', 'khong-co')`)).rejects.toThrow(/foreign key/);
  });

  it("dữ liệu hỏng thì hoàn tác toàn bộ", async () => {
    const before = await snapshot();
    const backup = await exportDatabase(db);
    backup.tables.Version = '[{"id":"v9","doc":"khong-co"}]';
    await expect(restoreDatabase(db, backup)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it("từ chối khi database đích thiếu migration", async () => {
    const backup = await exportDatabase(db);
    await expect(restoreDatabase(db, { ...backup, migrations: ["2099_moi"] })).rejects.toThrow("thiếu migration");
  });
});
