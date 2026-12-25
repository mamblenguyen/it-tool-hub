// Lối thoát khi mất điện thoại và hết mã dự phòng:  npx tsx scripts/disable-2fa.ts <email>
// Đọc DATABASE_URL từ biến môi trường hoặc .env (ai có chuỗi kết nối database mới chạy được).
import "dotenv/config";
import { Client } from "pg";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Cách dùng: npx tsx scripts/disable-2fa.ts <email>");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const r = await db.query('DELETE FROM "TwoFactor" WHERE "userId" IN (SELECT id FROM "User" WHERE lower(email) = $1)', [email]);
    console.log(r.rowCount ? "Đã tắt đăng nhập 2 lớp." : "Không có gì để tắt.");
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
