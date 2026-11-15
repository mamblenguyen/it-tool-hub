import { describe, expect, it } from "vitest";
import { getTool, TOOL_KEYS } from "@/core/tools/registry";
import { NAV_ORDER, TOOL_NAV } from "@/components/shell/nav";

describe("tool registration", () => {
  it("registers the PDF to Word tool and exposes the navigation entry", () => {
    expect(getTool("pdf-to-word")).toMatchObject({
      key: "pdf-to-word",
      href: "/pdf-to-word",
      name: "Chuyển PDF sang Word",
    });
    expect(TOOL_KEYS).toContain("pdf-to-word");
    expect(NAV_ORDER).toContain("pdf-to-word");
    expect(TOOL_NAV["pdf-to-word"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: "/pdf-to-word", label: "Tạo DOCX" }),
      ]),
    );
  });

  it("keeps the existing image studio registration intact", () => {
    expect(getTool("image-studio")).toMatchObject({
      key: "image-studio",
      href: "/image-studio",
      name: "Xử lý ảnh",
    });
    expect(TOOL_KEYS).toContain("image-studio");
    expect(NAV_ORDER).toContain("image-studio");
    expect(TOOL_NAV["image-studio"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: "/image-studio", label: "Chỉnh sửa ảnh" }),
      ]),
    );
  });

  it("registers the translate studio tool and exposes the navigation entry", () => {
    expect(getTool("translate-studio")).toMatchObject({
      key: "translate-studio",
      href: "/translate-studio",
      name: "365 Translate Studio",
    });
    expect(TOOL_KEYS).toContain("translate-studio");
    expect(NAV_ORDER).toContain("translate-studio");
    expect(TOOL_NAV["translate-studio"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: "/translate-studio", label: "Tổng quan" }),
      ]),
    );
  });
  it("registers AI Image Studio with all sub-pages and admin-editable settings", () => {
    const tool = getTool("ai-image-studio");
    expect(tool).toMatchObject({ key: "ai-image-studio", href: "/ai-image-studio", name: "AI Image Studio", category: "tool" });
    expect(NAV_ORDER).toContain("ai-image-studio");
    expect(TOOL_NAV["ai-image-studio"].map((l) => l.href)).toEqual([
      "/ai-image-studio",
      "/ai-image-studio/generate",
      "/ai-image-studio/edit",
      "/ai-image-studio/variations",
      "/ai-image-studio/background",
      "/ai-image-studio/upscale",
      "/ai-image-studio/text",
      "/ai-image-studio/prompt-builder",
      "/ai-image-studio/gallery",
      "/ai-image-studio/models",
    ]);
    const keys = (tool?.settings ?? []).map((s) => s.key);
    for (const k of ["AI_STUDIO_CF_ACCOUNT_ID", "AI_STUDIO_CF_API_TOKEN", "AI_STUDIO_CLOUD_MODEL", "AI_STUDIO_DAILY_LIMIT", "AI_STUDIO_MODEL_HOST", "AI_STUDIO_BG_MODEL", "AI_STUDIO_GALLERY_LIMIT"]) expect(keys).toContain(k);
    // API token phải là cài đặt bí mật (không hiện lại, không gửi xuống trình duyệt)
    for (const s of tool?.settings ?? []) if (/TOKEN|SECRET|KEY/.test(s.key)) expect(s.secret, s.key).toBe(true);
  });

  it("registers Dev Studio with sub-pages and settings", () => {
    const tool = getTool("dev-studio");
    expect(tool).toMatchObject({ key: "dev-studio", href: "/dev-studio", name: "Dev Toolbox", category: "tool" });
    expect(TOOL_KEYS).toContain("dev-studio");
    expect(NAV_ORDER).toContain("dev-studio");
    expect(TOOL_NAV["dev-studio"].map((l) => l.href)).toEqual([
      "/dev-studio",
      "/dev-studio/jwt",
      "/dev-studio/regex",
      "/dev-studio/encoder",
      "/dev-studio/crypto",
    ]);
  });

  it("registers Database & Schema Studio with sub-pages and settings", () => {
    const tool = getTool("db-studio");
    expect(tool).toMatchObject({ key: "db-studio", href: "/db-studio", name: "Database & Schema", category: "tool" });
    expect(TOOL_KEYS).toContain("db-studio");
    expect(NAV_ORDER).toContain("db-studio");
    expect(TOOL_NAV["db-studio"].map((l) => l.href)).toEqual([
      "/db-studio",
      "/db-studio/converter",
      "/db-studio/mock-data",
      "/db-studio/sql",
    ]);
  });
});
