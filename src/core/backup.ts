import "server-only";
import { spawn } from "node:child_process";
import { AppError } from "@/core/errors";
import { databaseUrl } from "@/core/db-config";

const MAX_BYTES = 500 * 1024 * 1024;

/** pg_dump định dạng custom (khôi phục bằng deploy/vps/restore.sh). Mật khẩu truyền qua biến môi trường, không qua tham số. */
export async function dumpDatabase(): Promise<{ data: Buffer; name: string }> {
  const url = new URL(databaseUrl() ?? "");
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1),
    ...(url.searchParams.get("sslmode") ? { PGSSLMODE: url.searchParams.get("sslmode")! } : {}),
  };
  const data = await new Promise<Buffer>((resolve, reject) => {
    // pg_dump là chương trình của hệ điều hành, không phải file của dự án: không để Turbopack lần theo đường dẫn
    const child = spawn(/*turbopackIgnore: true*/ process.env.PG_DUMP_PATH || "pg_dump", ["--format=custom", "--no-owner"], { env, timeout: 5 * 60_000 });
    const chunks: Buffer[] = [];
    let size = 0;
    let errors = "";
    child.stdout.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BYTES) child.kill();
      else chunks.push(c);
    });
    child.stderr.on("data", (c: Buffer) => (errors += c.toString().slice(0, 2000)));
    child.on("error", () => reject(new AppError("INTERNAL", "Máy chủ không có pg_dump")));
    child.on("close", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new AppError("INTERNAL", `pg_dump lỗi: ${errors.slice(0, 300)}`))));
  });
  // file hỏng hoặc rỗng không được coi là bản sao lưu
  if (data.length < 100 || data.subarray(0, 5).toString() !== "PGDMP") throw new AppError("INTERNAL", "Bản sao lưu không hợp lệ");
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).replace(/[-:]/g, "").replace(" ", "-");
  return { data, name: `hub-${stamp}.dump` };
}
