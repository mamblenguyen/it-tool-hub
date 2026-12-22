import { describe, expect, it } from "vitest";
import { TOOL_KEYS, TOOLS } from "@/core/tools/registry";
import { CALCULATORS } from "@/modules/calculators/catalog";
import { appSections, solidOf } from "./app-grid";

const hrefs = (owned: typeof TOOL_KEYS) => appSections(owned).flatMap((s) => s.apps.map((a) => a.href));

describe("trang tất cả công cụ", () => {
  it("có đủ mọi tool và tiện ích, không trùng", () => {
    const all = hrefs(TOOL_KEYS);
    expect(all).toHaveLength(TOOLS.length + CALCULATORS.length);
    expect(new Set(all).size).toBe(all.length);
  });
  it("chỉ hiện tool người dùng có; tiện ích công khai luôn hiện", () => {
    expect(hrefs([])).toHaveLength(CALCULATORS.length);
    expect(hrefs(["expense"])).toHaveLength(CALCULATORS.length + 1);
  });
  it("mọi icon đều có màu riêng theo accent", () => {
    for (const t of TOOLS) if (!t.accent.includes("slate")) expect(solidOf(t.accent), t.key).not.toContain("slate");
  });
});
