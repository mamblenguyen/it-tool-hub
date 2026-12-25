// Đưa cấu hình sao lưu vào Secrets của GitHub: node scripts/setup-backup.mjs
// Chạy trên máy của bạn, sau khi đã tạo remote "gdrive" bằng `rclone config` (xem docs/SAO-LUU.md).
// Giá trị bí mật đi thẳng sang `gh` qua stdin, không in ra màn hình và không ghi ra file.
import { execFileSync } from "node:child_process";
import readline from "node:readline";

const run = (cmd, args, input) => execFileSync(cmd, args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"] });

function ask(question, { hidden = false } = {}) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    const write = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (s) => (s.includes(question) ? write(s) : undefined);
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    }),
  );
}

const fail = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

let drive;
try {
  drive = JSON.parse(run("rclone", ["config", "dump"])).gdrive;
} catch {
  fail("Không chạy được rclone. Cài rclone rồi mở lại terminal.");
}
if (!drive?.token) fail('Chưa có remote tên "gdrive". Chạy `rclone config` trước.');
if (!drive.client_id || !drive.client_secret) fail("Remote gdrive chưa dùng client_id riêng của bạn.");
if (drive.scope !== "drive.file") fail('Remote gdrive phải chọn phạm vi "drive.file".');

const url = await ask("Dán chuỗi kết nối Neon trực tiếp (DATABASE_URL_UNPOOLED) rồi Enter: ", { hidden: true });
if (!/^postgres(ql)?:\/\/.+@.+\.neon\.tech\//.test(url)) fail("Đó không phải chuỗi kết nối Neon.");
if (new URL(url).hostname.includes("-pooler")) fail("Đó là chuỗi qua pooler. Lấy DATABASE_URL_UNPOOLED.");

const pass = await ask("Đặt mật khẩu mã hóa bản sao lưu (ít nhất 16 ký tự, không dấu): ", { hidden: true });
if (pass.length < 16 || !/^[\x21-\x7e]+$/.test(pass)) fail("Cần ít nhất 16 ký tự, không dấu, không khoảng trắng.");
if ((await ask("Gõ lại mật khẩu: ", { hidden: true })) !== pass) fail("Hai lần gõ không khớp.");

const secrets = {
  NEON_DATABASE_URL: url,
  BACKUP_PASSPHRASE: pass,
  GDRIVE_CLIENT_ID: drive.client_id,
  GDRIVE_CLIENT_SECRET: drive.client_secret,
  GDRIVE_TOKEN: drive.token,
};
for (const [name, value] of Object.entries(secrets)) {
  run("gh", ["secret", "set", name], value);
  console.log(`✓ ${name}`);
}
run("gh", ["variable", "set", "BACKUP_ENABLED", "--body", "1"]);
console.log("\nXong. Lưu mật khẩu mã hóa vào trình quản lý mật khẩu: mất nó thì không mở được bản sao lưu nào.");
console.log("Chạy thử ngay: gh workflow run backup-db.yml");
