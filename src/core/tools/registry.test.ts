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
});
