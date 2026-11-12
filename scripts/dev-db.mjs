// PostgreSQL chạy ngay trong thư mục dự án (không cần cài PostgreSQL hay Docker) — CHỈ dùng khi phát triển trên máy.
//   npm run db:local         → khởi động (lần đầu tự khởi tạo), chạy nền
//   npm run db:local:stop    → tắt
// Dữ liệu nằm ở ./.pgdata (đã có trong .gitignore). Trên Vercel dùng PostgreSQL của Neon, không dùng script này.
//
// Chuỗi kết nối tương ứng (đặt trong .env):
//   DATABASE_URL="postgresql://hub:hub@localhost:5434/it_tool_hub"
//
// Dùng initdb/pg_ctl thay vì gọi thẳng postgres.exe: pg_ctl tự hạ quyền nên chạy được cả khi
// Windows đang ở tài khoản Administrator.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import pg from "pg";

const require = createRequire(import.meta.url);
const PLATFORM_PKG = { win32: "windows-x64", darwin: os.arch() === "arm64" ? "darwin-arm64" : "darwin-x64", linux: os.arch() === "arm64" ? "linux-arm64" : "linux-x64" }[process.platform];
// The package does not export package.json, so locate it through its main entry and walk up to the package root
let pkgRoot = path.dirname(require.resolve(`@embedded-postgres/${PLATFORM_PKG}`));
while (!fs.existsSync(path.join(pkgRoot, "native"))) pkgRoot = path.dirname(pkgRoot);
const binDir = path.join(pkgRoot, "native", "bin");
const exe = (name) => path.join(binDir, process.platform === "win32" ? `${name}.exe` : name);

const PORT = Number(process.env.LOCAL_DB_PORT || 5434);
const dataDir = path.resolve(".pgdata");
const logFile = path.join(dataDir, "server.log");

function run(bin, args) {
  // The server started by pg_ctl would inherit our stdout and keep pipes (e.g. `| tail`) open forever
  // (server output goes to the -l log file instead)
  const stdio = bin === "pg_ctl" && args.includes("start") ? "ignore" : "inherit";
  const r = spawnSync(exe(bin), args, { stdio });
  if (r.status !== 0) {
    console.error(`\n${bin} thất bại (mã ${r.status}). Xem log: ${logFile}`);
    process.exit(r.status ?? 1);
  }
}

const isRunning = () => spawnSync(exe("pg_ctl"), ["-D", dataDir, "status"], { stdio: "ignore" }).status === 0;

if (process.argv[2] === "stop") {
  if (isRunning()) run("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"]);
  else console.log("PostgreSQL không chạy.");
  process.exit(0);
}

if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
  console.log("Khởi tạo thư mục dữ liệu .pgdata ...");
  const pwFile = path.join(os.tmpdir(), `hub-pg-pw-${process.pid}`);
  fs.writeFileSync(pwFile, "hub\n");
  try {
    run("initdb", ["-D", dataDir, "-U", "hub", `--pwfile=${pwFile}`, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C", "-N"]);
  } finally {
    fs.rmSync(pwFile, { force: true });
  }
}

if (isRunning()) {
  console.log("PostgreSQL đã đang chạy.");
} else {
  run("pg_ctl", ["-D", dataDir, "-o", `-p ${PORT}`, "-l", logFile, "-w", "-t", "30", "start"]);
}

const client = new pg.Client({ connectionString: `postgresql://hub:hub@localhost:${PORT}/postgres` });
await client.connect();
const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = 'it_tool_hub'");
if (exists.rowCount === 0) await client.query('CREATE DATABASE "it_tool_hub"');
await client.end();
console.log(`PostgreSQL sẵn sàng: postgresql://hub:hub@localhost:${PORT}/it_tool_hub`);
