/**
 * Copies everything from the Docs-api PostgreSQL database into the Hub database (tool "Tài liệu API").
 *
 *   SOURCE_DOCS_DATABASE_URL="postgresql://..." npm run migrate:docs -- [--dry-run] [--super-admins=a@x.vn,b@x.vn]
 *
 * - The source is opened in a READ ONLY transaction: Docs-api is never modified and keeps working.
 * - Accounts are matched by email. A Docs-api account becomes a Hub account with access to the Docs tool
 *   (its old role ADMIN / EDITOR / REVIEWER becomes the Docs role). Nobody becomes Super Admin unless listed in
 *   --super-admins. If the email already exists in the Hub (e.g. imported from OurTask) the accounts are merged.
 * - Sessions are not copied: everybody signs in again.
 * - Safe to run again: rows that already exist (same id) are skipped.
 * DATABASE_URL decides which Hub database is written.
 */
import "dotenv/config";
import pg from "pg";

const DRY = process.argv.includes("--dry-run");
const SUPER = new Set(
  (process.argv.find((a) => a.startsWith("--super-admins="))?.split("=")[1] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

const sourceUrl = process.env.SOURCE_DOCS_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!sourceUrl) throw new Error("Thiếu SOURCE_DOCS_DATABASE_URL (database PostgreSQL của Docs-api).");
if (!targetUrl) throw new Error("Thiếu DATABASE_URL (database của Hub).");
if (sourceUrl === targetUrl) throw new Error("Nguồn và đích trùng nhau.");

/** Tables in foreign-key order, with the columns that point at a user. `selfRef` is a parent column in the same table. */
const TABLES: { name: string; userCols?: string[]; selfRef?: string }[] = [
  { name: "Space" },
  { name: "SpaceMember", userCols: ["userId"] },
  { name: "Category", selfRef: "parentId" },
  { name: "NavItem", selfRef: "parentId" },
  { name: "Document", userCols: ["authorId"] },
  { name: "DocumentVersion", userCols: ["createdById"] },
  { name: "ReviewEvent", userCols: ["userId"] },
  { name: "Media", userCols: ["uploadedById"] },
  { name: "ApiVersion" },
  { name: "ApiServer" },
  { name: "ApiGroup" },
  { name: "Endpoint" },
  { name: "EndpointParameter" },
  { name: "EndpointResponse" },
  { name: "EndpointRevision" },
  { name: "EndpointExample" },
  { name: "ApiSchema" },
  { name: "ErrorCode" },
  { name: "OpenApiImport", userCols: ["userId"] },
  { name: "Feedback" },
  { name: "AuditLog", userCols: ["userId"] },
  { name: "SearchQueryLog" },
];

const JSON_TYPES = new Set([114, 3802]); // json, jsonb

async function main() {
  const src = new pg.Client({ connectionString: sourceUrl });
  const dst = new pg.Client({ connectionString: targetUrl });
  await src.connect();
  await dst.connect();
  await src.query("BEGIN TRANSACTION READ ONLY");
  console.log(`${DRY ? "[THỬ — không ghi gì] " : ""}Chuyển dữ liệu Docs-api → Hub`);

  try {
    await dst.query("BEGIN");

    // ---------- accounts ----------
    const users = (await src.query(`SELECT * FROM "User"`)).rows as { id: string; email: string; name: string; passwordHash: string; role: string; active: boolean; createdAt: Date }[];
    const idMap = new Map<string, string>();
    let created = 0;
    let merged = 0;
    for (const u of users) {
      const email = u.email.toLowerCase();
      const existing = (await dst.query(`SELECT id FROM "User" WHERE email = $1`, [email])).rows[0] as { id: string } | undefined;
      let id = existing?.id;
      if (!id) {
        id = u.id;
        await dst.query(
          `INSERT INTO "User" (id, email, name, "passwordHash", "systemRole", active, "mustChangePassword", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, false, $7, now()) ON CONFLICT (id) DO NOTHING`,
          [id, email, u.name, u.passwordHash, SUPER.has(email) ? "SUPER_ADMIN" : "USER", u.active, u.createdAt],
        );
        created++;
      } else {
        merged++;
        if (SUPER.has(email)) await dst.query(`UPDATE "User" SET "systemRole" = 'SUPER_ADMIN' WHERE id = $1`, [id]);
      }
      idMap.set(u.id, id);
      // the old global role becomes the role in the Docs tool (keep a role granted earlier if there is one)
      await dst.query(
        `INSERT INTO "ToolAccess" (id, "userId", tool, role, "createdAt", "updatedAt")
         VALUES ($1, $2, 'docs', $3, now(), now()) ON CONFLICT ("userId", tool) DO NOTHING`,
        [`mig_docs_${u.id}`, id, u.role],
      );
    }
    console.log(`  Tài khoản: ${users.length} (tạo mới ${created}, gộp với tài khoản sẵn có ${merged})`);

    // ---------- content ----------
    for (const t of TABLES) {
      const res = await src.query(`SELECT * FROM "${t.name}"`);
      if (res.rows.length === 0) {
        console.log(`  ${t.name}: 0`);
        continue;
      }
      const cols = res.fields.map((f) => f.name);
      const jsonCols = new Set(res.fields.filter((f) => JSON_TYPES.has(f.dataTypeID)).map((f) => f.name));
      if (t.name === "AuditLog" && !cols.includes("tool")) cols.push("tool");
      const colList = cols.map((c) => `"${c}"`).join(", ");
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
      let inserted = 0;
      for (const row of res.rows) {
        const r = { ...row } as Record<string, unknown>;
        for (const c of t.userCols ?? []) if (r[c]) r[c] = idMap.get(r[c] as string) ?? null;
        if (t.selfRef) r[t.selfRef] = null; // parents are linked in a second pass
        if (t.name === "AuditLog") r.tool = "docs";
        const values = cols.map((c) => (jsonCols.has(c) && r[c] !== null && r[c] !== undefined ? JSON.stringify(r[c]) : r[c]));
        const out = await dst.query(`INSERT INTO "${t.name}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`, values);
        inserted += out.rowCount ?? 0;
      }
      if (t.selfRef) {
        for (const row of res.rows) {
          if (row[t.selfRef]) await dst.query(`UPDATE "${t.name}" SET "${t.selfRef}" = $1 WHERE id = $2`, [row[t.selfRef], row.id]);
        }
      }
      console.log(`  ${t.name}: ${res.rows.length} (thêm mới ${inserted}, đã có ${res.rows.length - inserted})`);
    }

    if (DRY) {
      await dst.query("ROLLBACK");
      console.log("Chế độ thử: đã hoàn tác, database Hub không thay đổi.");
    } else {
      await dst.query("COMMIT");
      console.log("Xong. Mọi người đăng nhập Hub bằng email và mật khẩu cũ của Docs-api.");
    }
  } catch (e) {
    await dst.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await src.query("ROLLBACK").catch(() => {});
    await src.end();
    await dst.end();
  }
}

main().catch((e) => {
  console.error(`Lỗi: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
