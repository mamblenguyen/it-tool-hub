export type HealthReason =
  | "missing_database_url"
  | "invalid_database_url"
  | "db_unreachable"
  | "db_auth_failed"
  | "db_unknown_database"
  | "db_tls_error"
  | "schema_not_migrated"
  | "unknown";

/** What to do for each reason. Only these fixed strings are ever shown to visitors, never the raw error. */
export const HEALTH_HINTS: Record<HealthReason, string> = {
  missing_database_url: "Chưa có biến DATABASE_URL cho môi trường này. Vercel: Storage → tạo/kết nối database với project (hoặc Settings → Environment Variables), rồi Redeploy.",
  invalid_database_url: "DATABASE_URL không đúng định dạng postgresql://USER:PASSWORD@HOST:PORT/DBNAME. Kiểm tra mật khẩu có ký tự đặc biệt chưa được mã hóa URL.",
  db_unreachable: "Không kết nối được tới máy chủ PostgreSQL: sai HOST/PORT, database đang ngủ/bị tạm dừng, hoặc firewall chặn.",
  db_auth_failed: "PostgreSQL từ chối tài khoản: sai USER hoặc PASSWORD.",
  db_unknown_database: "Database trong DATABASE_URL không tồn tại.",
  db_tls_error: "Lỗi TLS/SSL khi kết nối. Chuỗi kết nối của nhà cung cấp thường cần ?sslmode=require.",
  schema_not_migrated: "Kết nối được nhưng chưa có bảng. Bản Production tự chạy prisma migrate deploy khi build nếu DATABASE_URL đã có lúc đó; nếu không hãy Redeploy.",
  unknown: "Lỗi không xác định. Xem Vercel → Logs để biết chi tiết.",
};

/** Maps a driver / Prisma error to a safe, fixed reason code. */
export function classifyDbError(error: unknown): HealthReason {
  const e = error as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } } | null;
  const text = [e?.code, e?.message, e?.cause?.code, e?.cause?.message].filter((x) => typeof x === "string" || typeof x === "number").join(" ");
  if (/certificate|\bssl\b|\btls\b|handshake|no pg_hba\.conf entry/i.test(text)) return "db_tls_error";
  if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|EHOSTUNREACH|connection timeout|timeout exceeded when trying to connect|terminating connection/i.test(text)) return "db_unreachable";
  if (/password authentication failed|\b28P01\b|\b28000\b|authentication failed/i.test(text)) return "db_auth_failed";
  if (/database ".*" does not exist|\b3D000\b/i.test(text)) return "db_unknown_database";
  if (/P2021|relation ".*" does not exist|\b42P01\b|does not exist in the current database/i.test(text)) return "schema_not_migrated";
  return "unknown";
}

/** True when the URL looks like postgresql://user[:pass]@host[:port]/database[?params] */
export function isValidDatabaseUrl(raw: string): boolean {
  if (/\s/.test(raw)) return false;
  try {
    const u = new URL(raw);
    const portOk = u.port === "" || (Number(u.port) > 0 && Number(u.port) < 65536);
    return (u.protocol === "postgresql:" || u.protocol === "postgres:") && u.hostname !== "" && u.username !== "" && u.pathname.length > 1 && portOk;
  } catch {
    return false;
  }
}
