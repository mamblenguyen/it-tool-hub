// Runs the HTTP smoke tests against a throwaway database so real data is never touched:
// create <db>_smoke -> migrate -> seed -> `next start` on :3200 -> smoke tests -> stop server -> drop database.
// Requires a production build (`npm run build`) and a role that may create databases.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import pg from "pg";

// Locally the settings come from .env; in CI they are already environment variables.
if (existsSync(".env")) process.loadEnvFile(".env");
const real = new URL(process.env.DATABASE_URL);
const testDb = `${real.pathname.slice(1)}_smoke`;
const testUrl = new URL(real);
testUrl.pathname = `/${testDb}`;
const adminUrl = new URL(real);
adminUrl.pathname = "/postgres";
const PORT = 3200;

// The child processes must only ever see the throwaway database, whatever else is set in the shell.
const env = { ...process.env, DATABASE_URL: testUrl.toString() };
for (const k of ["DATABASE_URL_UNPOOLED", "POSTGRES_URL", "POSTGRES_URL_NON_POOLING", "POSTGRES_PRISMA_URL"]) delete env[k];

const withAdmin = async (fn) => {
  const c = new pg.Client({ connectionString: adminUrl.toString() });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};
const dropDb = (c) => c.query(`DROP DATABASE IF EXISTS "${testDb}" WITH (FORCE)`);
const run = (cmd, extra = {}) => {
  const r = spawnSync(cmd, { shell: true, stdio: "inherit", env, ...extra });
  if (r.status !== 0) throw new Error(`command failed (${r.status}): ${cmd}`);
};

let server;
let failed = true;
try {
  await withAdmin(async (c) => {
    await dropDb(c);
    // Same encoding/locale as the real database: a cluster whose default is not UTF8 (e.g. WIN1252 on a local
    // Windows install) would otherwise reject the Vietnamese text in migrations and seed data.
    const { rows } = await c.query("SELECT pg_encoding_to_char(encoding) AS enc, datcollate, datctype FROM pg_database WHERE datname = $1", [real.pathname.slice(1)]);
    const ident = (v) => `'${String(v).replace(/'/g, "''")}'`;
    await c.query(
      rows[0]
        ? `CREATE DATABASE "${testDb}" TEMPLATE template0 ENCODING ${ident(rows[0].enc)} LC_COLLATE ${ident(rows[0].datcollate)} LC_CTYPE ${ident(rows[0].datctype)}`
        : `CREATE DATABASE "${testDb}"`,
    );
  });
  console.log(`> temporary database ${testDb}`);

  run("npx prisma migrate deploy");
  run("npx tsx prisma/seed.ts");

  server = spawn(`npx next start -p ${PORT}`, { shell: true, env, stdio: "ignore" });
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/login`)).ok) break;
    } catch {
      /* not up yet */
    }
    if (i > 60) throw new Error("server did not start");
    await new Promise((r) => setTimeout(r, 500));
  }

  run("npx tsx scripts/smoke-http.mts", { env: { ...env, BASE: `http://localhost:${PORT}` } });
  failed = false;
} catch (e) {
  console.error(String(e.message ?? e));
} finally {
  if (server?.pid) {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill("SIGTERM");
  }
  await new Promise((r) => setTimeout(r, 800));
  try {
    await withAdmin(dropDb);
    console.log(`> dropped ${testDb}`);
  } catch (e) {
    console.error("could not drop the temporary database:", String(e.message ?? e));
  }
  process.exit(failed ? 1 : 0);
}
