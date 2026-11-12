import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Table names in PostgreSQL migrations are quoted and therefore case-sensitive. A hand-edited migration with a typo
// (or a name that does not match the model) only fails when it is applied to a real database, i.e. during deploy.
// This test catches that early, without needing a database.
const root = path.resolve(__dirname, "../../prisma");
// The schema is split per tool (prisma/schema/*.prisma)
const schemaText = readdirSync(path.join(root, "schema"))
  .filter((f) => f.endsWith(".prisma"))
  .map((f) => readFileSync(path.join(root, "schema", f), "utf8"))
  .join("\n");
const models = [...schemaText.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
const migrations = readdirSync(path.join(root, "migrations"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, sql: readFileSync(path.join(root, "migrations", d.name, "migration.sql"), "utf8") }));

const TABLE_REFS = [
  /CREATE TABLE\s+"([^"]+)"/g,
  /ALTER TABLE\s+"([^"]+)"/g,
  /DROP TABLE\s+(?:IF EXISTS\s+)?"([^"]+)"/g,
  /RENAME TABLE\s+"([^"]+)"/g,
  /REFERENCES\s+"([^"]+)"/g,
  /(?:CREATE\s+(?:UNIQUE\s+|FULLTEXT\s+)?INDEX|DROP INDEX)\s+"[^"]+"\s+ON\s+"([^"]+)"/g,
];

describe("prisma migrations", () => {
  it("find the models of the schema", () => {
    expect(models).toEqual(expect.arrayContaining(["User", "ToolAccess", "Document", "SpaceMember", "Task", "TaskProject"]));
    expect(migrations.length).toBeGreaterThan(0);
  });

  it.each(migrations.map((m) => [m.name, m.sql] as const))("%s refers to tables with the exact case used in the Prisma schema", (_name, sql) => {
    const wrong: string[] = [];
    for (const re of TABLE_REFS) {
      for (const m of sql.matchAll(re)) {
        const table = m[1];
        if (table === "_prisma_migrations") continue;
        if (!models.includes(table)) wrong.push(`${table}${models.find((x) => x.toLowerCase() === table.toLowerCase()) ? ` (should be ${models.find((x) => x.toLowerCase() === table.toLowerCase())})` : " (unknown table)"}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
