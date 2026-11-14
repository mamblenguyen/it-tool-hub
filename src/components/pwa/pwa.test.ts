import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { TOOLS } from "@/core/tools/registry";

const ROOT = path.resolve(__dirname, "../../..");
const PUBLIC = path.join(ROOT, "public");
const pngSize = (file: string) => {
  const b = readFileSync(file);
  expect(b.subarray(1, 4).toString("latin1")).toBe("PNG");
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe("PWA manifest", () => {
  const m = manifest();

  it("has what browsers require to offer installation", () => {
    expect(m.name).toBe("IT Tool Hub");
    expect(m.short_name).toBeTruthy();
    expect(m.start_url).toMatch(/^\//);
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toMatch(/^#/);
    expect(m.background_color).toMatch(/^#/);
  });

  it("ships PNG icons of the declared sizes, including a maskable one", () => {
    const icons = m.icons ?? [];
    for (const icon of icons) {
      const file = path.join(PUBLIC, icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      if (icon.type === "image/png") expect(pngSize(file)).toBe(icon.sizes);
    }
    expect(icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
    expect(pngSize(path.join(ROOT, "src/app/apple-icon.png"))).toBe("180x180");
    expect(pngSize(path.join(ROOT, "src/app/icon.png"))).toBe("192x192");
  });

  it("shortcuts open real tools", () => {
    const hrefs = TOOLS.map((t) => t.href);
    for (const s of m.shortcuts ?? []) expect(hrefs, s.url).toContain(s.url.split("?")[0]);
  });
});

describe("service worker", () => {
  const sw = readFileSync(path.join(PUBLIC, "sw.js"), "utf8");

  it("is valid JavaScript", () => {
    expect(() => execFileSync(process.execPath, ["--check", path.join(PUBLIC, "sw.js")])).not.toThrow();
  });

  it("never caches pages, APIs, server actions or RSC data (private per user)", () => {
    expect(sw).toMatch(/request\.method !== "GET"\) return/);
    expect(sw).toMatch(/startsWith\("\/api\/"\)/);
    expect(sw).toMatch(/_rsc/);
    // điều hướng: chỉ lấy từ mạng, không put vào cache
    const page = sw.slice(sw.indexOf("async function networkFirstPage"), sw.indexOf("async function cacheFirst"));
    expect(page).not.toMatch(/\.put\(/);
  });

  it("precaches the offline page it falls back to", () => {
    expect(sw).toContain('const OFFLINE_URL = "/offline.html"');
    expect(existsSync(path.join(PUBLIC, "offline.html"))).toBe(true);
  });
});
