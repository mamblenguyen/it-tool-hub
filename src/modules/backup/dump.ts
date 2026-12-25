// Xuất và khôi phục toàn bộ dữ liệu bằng SQL (Vercel không có pg_dump). Cấu trúc bảng do migration Prisma tạo,
// file sao lưu chỉ chứa dữ liệu.
import type { Client } from "pg";
import type { Backup } from "./format";

/** Phiên đăng nhập và bộ đếm giới hạn không cần giữ lại. */
const SKIP = new Set(["Session", "RateLimit"]);

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function tableNames(db: Client) {
  const r = await db.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename",
  );
  return r.rows.map((x) => x.tablename);
}

async function migrationNames(db: Client) {
  const has = await db.query<{ ok: boolean }>("SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS ok");
  if (!has.rows[0].ok) return [];
  const r = await db.query<{ migration_name: string }>(
    'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1',
  );
  return r.rows.map((x) => x.migration_name);
}

export async function exportDatabase(db: Client): Promise<Backup> {
  // một ảnh chụp duy nhất: dữ liệu các bảng khớp nhau dù đang có người dùng
  await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const tables: Backup["tables"] = {};
    for (const name of await tableNames(db)) {
      if (SKIP.has(name)) continue;
      // cấu hình sao lưu (token Google, mật khẩu) không đi theo bản sao lưu
      const where = name === "ToolSetting" ? "WHERE tool <> 'backup'" : "";
      const r = await db.query<{ data: string }>(`SELECT coalesce(json_agg(t), '[]')::text AS data FROM (SELECT * FROM ${ident(name)} ${where}) t`);
      tables[name] = r.rows[0].data;
    }
    return { format: 1, createdAt: new Date().toISOString(), migrations: await migrationNames(db), tables };
  } finally {
    await db.query("ROLLBACK");
  }
}

/** XÓA dữ liệu hiện có rồi nạp bản sao lưu, tất cả trong một transaction. Trả về số dòng mỗi bảng. */
export async function restoreDatabase(db: Client, backup: Backup): Promise<Record<string, number>> {
  if (backup.format !== 1) throw new Error("Phiên bản file sao lưu không được hỗ trợ");
  const applied = new Set(await migrationNames(db));
  const missing = backup.migrations.filter((m) => !applied.has(m));
  if (missing.length) throw new Error(`Database đích thiếu migration: ${missing.join(", ")}. Hãy chạy "npx prisma migrate deploy" trước.`);

  const existing = await tableNames(db);
  const unknown = Object.keys(backup.tables).filter((t) => !existing.includes(t));
  if (unknown.length) throw new Error(`Database đích thiếu bảng: ${unknown.join(", ")}`);

  const counts: Record<string, number> = {};
  await db.query("BEGIN");
  try {
    // gỡ khóa ngoại để nạp theo thứ tự bất kỳ; gắn lại sẽ kiểm tra toàn bộ dữ liệu
    const fks = (
      await db.query<{ tbl: string; name: string; def: string }>(
        "SELECT conrelid::regclass::text AS tbl, quote_ident(conname) AS name, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace",
      )
    ).rows;
    for (const fk of fks) await db.query(`ALTER TABLE ${fk.tbl} DROP CONSTRAINT ${fk.name}`);
    if (existing.length) await db.query(`TRUNCATE ${existing.map(ident).join(", ")}`);

    for (const [name, data] of Object.entries(backup.tables)) {
      const rows = JSON.parse(data) as Record<string, unknown>[];
      counts[name] = rows.length;
      if (!rows.length) continue;
      const cols = (
        await db.query<{ column_name: string }>(
          "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND is_generated = 'NEVER'",
          [name],
        )
      ).rows
        .map((c) => c.column_name)
        .filter((c) => c in rows[0])
        .map(ident)
        .join(", ");
      await db.query(`INSERT INTO ${ident(name)} (${cols}) SELECT ${cols} FROM json_populate_recordset(NULL::${ident(name)}, $1::json)`, [data]);
    }

    for (const fk of fks) await db.query(`ALTER TABLE ${fk.tbl} ADD CONSTRAINT ${fk.name} ${fk.def}`);
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
  return counts;
}
