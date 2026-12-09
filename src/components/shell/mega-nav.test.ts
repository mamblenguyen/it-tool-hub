import { describe, expect, it } from "vitest";
import { TOOL_KEYS } from "@/core/tools/registry";
import { Wallet } from "lucide-react";
import { MEGA_GROUPS, megaGroupOf, NAV_ORDER } from "./nav";
import { buildMegas, utilityItems, type MegaItem } from "./mega-nav";
import { CALCULATORS } from "@/modules/calculators/catalog";

const item = (key: string, over: Partial<MegaItem> = {}): MegaItem => ({ key, name: key, description: "", href: `/${key}`, icon: Wallet, accent: "", links: [], ...over });

describe("mega menu", () => {
  it("mọi tool nằm trong đúng một nhóm, không nhóm nào chứa tool lạ", () => {
    const all = MEGA_GROUPS.flatMap((g) => g.tools as readonly string[]);
    expect(new Set(all).size).toBe(all.length);
    for (const k of TOOL_KEYS) expect(all, `tool "${k}" chưa xếp vào nhóm mega menu`).toContain(k);
    for (const k of all) expect(TOOL_KEYS as string[], `"${k}" không có trong registry`).toContain(k);
  });

  it("thứ tự cũ NAV_ORDER vẫn đủ mọi tool (dùng cho tìm nhanh)", () => {
    for (const k of TOOL_KEYS) expect(NAV_ORDER).toContain(k);
  });

  it("tìm nhóm của một tool", () => {
    expect(megaGroupOf("id-photo")?.id).toBe("media");
    expect(megaGroupOf("dev-studio")?.id).toBe("dev");
    expect(megaGroupOf("reminders")?.id).toBe("life");
  });

  it("dựng nhóm: giữ thứ tự khai báo, tool khóa vẫn hiện, nhóm rỗng bị bỏ, tool lạ vào 'Khác', quản trị đứng cuối", () => {
    const megas = buildMegas(
      [item("reminders"), item("dev-studio"), item("tool-moi-chua-xep")],
      [item("id-photo", { locked: "upgrade" })],
      [item("admin:business", { showLinks: true })],
    );
    expect(megas.map((m) => m.id)).toEqual(["life", "media", "dev", "other", "admin"]);
    expect(megas.find((m) => m.id === "media")!.items[0].locked).toBe("upgrade");
    expect(megas.find((m) => m.id === "other")!.items.map((i) => i.key)).toEqual(["tool-moi-chua-xep"]);
    expect(buildMegas([], [], [])).toEqual([]);
  });

  it("tiện ích tính toán là một nhóm đứng đầu, đủ mọi tiện ích trong danh mục", () => {
    const utils = utilityItems();
    expect(utils.map((u) => u.href)).toEqual(CALCULATORS.map((c) => c.href));
    for (const u of utils) {
      expect(u.links).toHaveLength(1);
      expect(u.name.length).toBeGreaterThan(0);
    }
    const megas = buildMegas([item("reminders")], [], [], utils);
    expect(megas[0]).toMatchObject({ id: "util", all: { href: "/tinh" } });
    expect(megas[0].items).toHaveLength(CALCULATORS.length);
    expect(buildMegas([item("reminders")], [], []).map((m) => m.id)).toEqual(["life"]);
  });
});
