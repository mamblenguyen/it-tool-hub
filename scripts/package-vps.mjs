// Packs a VPS release after `BUILD_STANDALONE=1 next build` (see docs/DEPLOY-VPS.md).
//
//   node scripts/package-vps.mjs [release-name]   → dist/it-tool-hub-<release-name>.tar.gz
//
// Layout of the archive (extracted to /opt/it-tool-hub/releases/<id> by deploy/vps/deploy.sh):
//   server.js, .next/, node_modules/   Next.js standalone server (only the files the server really needs)
//   .next/static/, public/             static assets (standalone output does not copy them itself)
//   tools/                             Prisma CLI + migrations, to run `prisma migrate deploy` on the server
//   RELEASE                            release name + build time
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("Thiếu .next/standalone/server.js. Build trước bằng: BUILD_STANDALONE=1 npx next build");
  process.exit(1);
}

const name = (process.argv[2] || new Date().toISOString().replace(/\D/g, "").slice(0, 14)).replace(/[^\w.-]/g, "_");
const dist = path.join(root, "dist");
const out = path.join(dist, "release");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const copy = (from, to) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true, dereference: true });

console.log("> standalone server");
fs.cpSync(standalone, out, { recursive: true, dereference: true });
// never ship local secrets that `next build` may have traced into the standalone folder
for (const env of [".env", ".env.local", ".env.production", ".env.production.local"]) fs.rmSync(path.join(out, env), { force: true });
// Turbopack puts external packages (prisma client, pg, shiki) in .next/node_modules as symlinks with ABSOLUTE targets
// on the build machine (cpSync keeps them as links even with dereference). On the server they would dangle
// ("Cannot find module '@prisma/client-<hash>/runtime/client'"), so point them at the bundled node_modules instead.
function fixExternalLinks(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const link = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = fs.readlinkSync(link).replaceAll("\\", "/");
      const marker = "/.next/standalone/node_modules/";
      const at = target.lastIndexOf(marker);
      const real = at >= 0 ? path.join(out, "node_modules", target.slice(at + marker.length)) : path.resolve(path.dirname(link), target);
      if (!fs.existsSync(real)) throw new Error(`Không tìm thấy ${real} cho symlink ${link} -> ${target}`);
      fs.rmSync(link, { force: true });
      try {
        fs.symlinkSync(path.relative(path.dirname(link), real), link, "dir");
      } catch {
        fs.cpSync(real, link, { recursive: true, dereference: true }); // e.g. Windows without symlink permission
      }
    } else if (entry.isDirectory()) {
      fixExternalLinks(link); // scoped packages: @prisma/client-<hash>
    }
  }
}
fixExternalLinks(path.join(out, ".next", "node_modules"));
copy(".next/static", ".next/static");
if (fs.existsSync(path.join(root, "public"))) copy("public", "public");

console.log("> migration tools (prisma CLI)");
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const version = (pkg) => lock.packages[`node_modules/${pkg}`]?.version;
const tools = path.join(out, "tools");
fs.mkdirSync(tools, { recursive: true });
copy("prisma/schema", "tools/prisma/schema");
copy("prisma/migrations", "tools/prisma/migrations");
copy("prisma.config.ts", "tools/prisma.config.ts");
fs.writeFileSync(
  path.join(tools, "package.json"),
  JSON.stringify({ name: "it-tool-hub-tools", private: true, dependencies: { prisma: version("prisma"), dotenv: version("dotenv") } }, null, 2),
);
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
execFileSync(npm, ["install", "--omit=dev", "--no-audit", "--no-fund", "--no-package-lock"], { cwd: tools, stdio: "inherit", shell: process.platform === "win32" });

fs.writeFileSync(path.join(out, "RELEASE"), `${name}\nbuilt ${new Date().toISOString()}\n`);

console.log("> archive");
const archive = path.join(dist, `it-tool-hub-${name}.tar.gz`);
fs.rmSync(archive, { force: true });
execFileSync("tar", ["-czf", archive, "-C", out, "."], { stdio: "inherit" });
const mb = (fs.statSync(archive).size / 1024 / 1024).toFixed(1);
console.log(`\n✓ ${path.relative(root, archive)} (${mb} MB)`);
