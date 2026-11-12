// Runs vitest from the real (canonical) path of the project.
// On Windows a terminal opened at "e:\..." (lower-case drive) makes vitest load itself twice ("e:/" and "E:/"), and every
// test file then fails with "Cannot read properties of undefined (reading 'config')". Elsewhere this changes nothing.
//   npm test               → vitest run
//   npm test -- <filter>   → vitest run <filter>
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const cwd = realpathSync.native(process.cwd());
// the CLI entry is not in vitest's package "exports", so it is addressed by path
const cli = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
  env: { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" },
});
process.exit(result.status ?? 1);
