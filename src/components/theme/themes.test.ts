import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isThemeId, THEME_SCRIPT, THEMES } from "./themes";

const css = readFileSync(path.resolve(__dirname, "../../app/themes.css"), "utf8");

/** Chạy script khởi động trên một "trình duyệt" giả. */
function boot(stored: Record<string, string>, prefersDark = false) {
  const attrs: Record<string, string> = {};
  let dark = false;
  const root = { setAttribute: (k: string, v: string) => void (attrs[k] = v), classList: { toggle: (_: string, on: boolean) => void (dark = on) } };
  new Function("document", "localStorage", "window", THEME_SCRIPT)({ documentElement: root }, { getItem: (k: string) => stored[k] ?? null }, { matchMedia: () => ({ matches: prefersDark }) });
  return { theme: attrs["data-theme"], dark };
}

describe("giao diện chọn được", () => {
  it("mỗi theme (trừ mặc định) có khối CSS riêng", () => {
    for (const t of THEMES.filter((x) => x.id !== "classic")) expect(css).toContain(`html[data-theme="${t.id}"]`);
  });

  it("áp dụng lựa chọn đã lưu; giá trị lạ quay về mặc định; theme tối luôn tối", () => {
    expect(boot({})).toEqual({ theme: "classic", dark: false });
    expect(boot({}, true)).toEqual({ theme: "classic", dark: true });
    expect(boot({ "ui-theme": "soft", theme: "light" }, true)).toEqual({ theme: "soft", dark: false });
    expect(boot({ "ui-theme": "hacker", theme: "light" })).toEqual({ theme: "hacker", dark: true });
    expect(boot({ "ui-theme": "<script>" })).toEqual({ theme: "classic", dark: false });
    expect(isThemeId("cyber")).toBe(true);
    expect(isThemeId("x")).toBe(false);
  });
});
