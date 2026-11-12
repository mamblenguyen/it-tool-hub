import AdmZip from "adm-zip";
import { describe, expect, it } from "vitest";
import { extractProjectFiles, normalizeGitHubRepoUrl } from "@/modules/project-analyzer/source";

function zipOf(entries: Record<string, string | Buffer>) {
  const zip = new AdmZip();
  for (const [name, content] of Object.entries(entries)) zip.addFile(name, Buffer.isBuffer(content) ? content : Buffer.from(content));
  return zip.toBuffer();
}

describe("project source extraction", () => {
  it("reads text files and skips dependency folders", () => {
    const files = extractProjectFiles(zipOf({
      "app/package.json": '{"name":"demo"}',
      "app/src/index.ts": "export const a = 1;",
      "app/node_modules/x/index.js": "module.exports = 1;",
      "app/.git/config": "[core]",
    }));
    expect(files.map((f) => f.path).sort()).toEqual(["app/package.json", "app/src/index.ts"]);
  });

  it("skips highly compressible entries instead of inflating them (zip bomb)", () => {
    const bomb = Buffer.alloc(400_000, 0x41); // nén cực tốt → tỷ lệ nén bất thường
    const files = extractProjectFiles(zipOf({ "bomb.txt": bomb, "ok.ts": "const x = 1;" }));
    expect(files.map((f) => f.path)).toEqual(["ok.ts"]);
  });

  it("skips files above the per-file limit", () => {
    const big = Buffer.from(Array.from({ length: 600_000 }, (_, i) => String.fromCharCode(33 + ((i * 7919) % 90))).join(""));
    expect(extractProjectFiles(zipOf({ "big.js": big })).length).toBe(0);
  });

  it("rejects corrupt archives with a clear message", () => {
    expect(() => extractProjectFiles(Buffer.from("not a zip"))).toThrow(/ZIP/);
  });

  it("rejects owners/repos with unsafe characters", () => {
    expect(() => normalizeGitHubRepoUrl("https://github.com/a%2F..%2F/b")).toThrow();
  });
});
