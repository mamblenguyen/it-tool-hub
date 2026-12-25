// Khôi phục từ file .hubbk tải về từ Google Drive:  npx tsx scripts/restore-backup.ts <file.hubbk>
// XÓA toàn bộ dữ liệu của database đích. Database đích phải chạy migration trước (npx prisma migrate deploy).
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { Client } from "pg";
import { restoreDatabase } from "../src/modules/backup/dump";
import { openBackup } from "../src/modules/backup/format";

function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    muted = hidden;
  });
}

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Cách dùng: npx tsx scripts/restore-backup.ts <file.hubbk>");
    process.exit(1);
  }

  const backup = openBackup(readFileSync(path), await ask("Mật khẩu mã hóa (không hiện khi gõ): ", true));
  console.log(`Bản sao lưu lúc ${backup.createdAt}, ${Object.keys(backup.tables).length} bảng.`);
  const url = (await ask("Chuỗi kết nối database ĐÍCH (không hiện khi dán): ", true)).trim();
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    console.log(`Database đích: ${new URL(url).host}${new URL(url).pathname}`);
    if ((await ask('TOÀN BỘ dữ liệu ở đó sẽ bị XÓA. Gõ "yes" để tiếp tục: ')) !== "yes") throw new Error("Đã hủy, chưa thay đổi gì.");
    console.table(await restoreDatabase(db, backup));
    console.log("Khôi phục xong. Vào trang Quản trị → Sao lưu để kết nối lại Google Drive.");
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
