/**
 * Creates (or resets) a Super Admin of the Hub: manages accounts and has the top role in every tool.
 * Use this on production instead of the demo seed.
 *
 *   npm run admin:create
 *
 * ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD may be given as environment variables (needed in
 * non-interactive shells); otherwise they are asked for, with the password hidden.
 * DATABASE_URL decides which database is changed.
 */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseUrl, pgConfig } from "../src/core/db-config";
import { hashPassword } from "../src/core/auth/password";

const WEAK = new Set(["ChangeMe!12345", "password1234", "123456789012"]);

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

/** Reads a line from the terminal without echoing it (works with paste). */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    let buffer = "";
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(buffer);
        }
        if (ch === "\u0003") process.exit(130); // Ctrl+C
        if (ch === "\u007f" || ch === "\b") buffer = buffer.slice(0, -1);
        else buffer += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const interactive = !!process.stdin.isTTY;
  const email = (process.env.ADMIN_EMAIL || (interactive ? await ask("Email Super Admin: ") : "")).trim().toLowerCase();
  const name = (process.env.ADMIN_NAME || (interactive ? await ask("Tên hiển thị [Quản trị viên]: ") : "") || "Quản trị viên").trim();
  let password = process.env.ADMIN_PASSWORD ?? "";
  if (!password && interactive) {
    password = await askHidden("Mật khẩu (tối thiểu 12 ký tự): ");
    if (password !== (await askHidden("Nhập lại mật khẩu: "))) throw new Error("Hai lần nhập mật khẩu không khớp.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email không hợp lệ.");
  if (password.length < 12) throw new Error("Mật khẩu phải có ít nhất 12 ký tự.");
  if (WEAK.has(password)) throw new Error("Mật khẩu quá yếu / là mật khẩu mặc định.");
  if (!databaseUrl()) throw new Error("Thiếu DATABASE_URL.");

  const db = new PrismaClient({ adapter: new PrismaPg({ ...pgConfig(databaseUrl()), max: 2 }) });
  try {
    const passwordHash = await hashPassword(password);
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      await db.$transaction([
        db.user.update({ where: { id: existing.id }, data: { name, passwordHash, systemRole: "SUPER_ADMIN", active: true, mustChangePassword: false } }),
        db.session.deleteMany({ where: { userId: existing.id } }), // a password reset signs the user out everywhere
      ]);
      console.log(`Đã cập nhật tài khoản ${email}: vai trò Super Admin, đặt lại mật khẩu, đăng xuất mọi phiên.`);
    } else {
      await db.user.create({ data: { email, name, passwordHash, systemRole: "SUPER_ADMIN" } });
      console.log(`Đã tạo Super Admin ${email}.`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(`Lỗi: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
