// Build command used by Vercel (see vercel.json).
//   1. prisma generate
//   2. prisma migrate deploy   – Production deployments only (so a push to main also updates the schema)
//   3. next build
//
// If the migration fails the build fails, so Vercel keeps serving the previous deployment.
// Preview deployments never touch the database unless MIGRATE_ON_PREVIEW=true (use that only when
// the Preview environment has its own, separate DATABASE_URL).
import { spawnSync } from "node:child_process";

const run = (cmd) => {
  const r = spawnSync(cmd, { shell: true, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const target = process.env.VERCEL_ENV; // "production" | "preview" | "development" (undefined outside Vercel)
const hasDb = !!process.env.DATABASE_URL;
const migrate = hasDb && (target === "production" || (target === "preview" && process.env.MIGRATE_ON_PREVIEW === "true"));

run("npx prisma generate");

if (migrate) {
  console.log(`\n> prisma migrate deploy (${target})`);
  run("npx prisma migrate deploy");
} else {
  const why = !hasDb ? "DATABASE_URL is not set" : target === "preview" ? "preview deployment (set MIGRATE_ON_PREVIEW=true to enable)" : `VERCEL_ENV=${target ?? "unset"}`;
  console.log(`\n> skipping database migrations: ${why}`);
}

run("npx next build");
