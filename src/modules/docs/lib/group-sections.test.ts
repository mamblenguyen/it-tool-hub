import { describe, expect, it } from "vitest";
import { displayGroupTitle, foldSubSections, groupBySection, splitTitle, stripLeadingOrder } from "@/modules/docs/lib/group-sections";

describe("splitTitle", () => {
  it("splits on the first separator only", () => {
    expect(splitTitle("Admin · Phòng")).toEqual({ section: "Admin", label: "Phòng" });
    expect(splitTitle("Khách · Giữ chỗ · Khung giờ")).toEqual({ section: "Khách", label: "Giữ chỗ · Khung giờ" });
  });
  it("leaves plain titles alone", () => {
    expect(splitTitle("Đăng nhập")).toEqual({ section: null, label: "Đăng nhập" });
    expect(splitTitle("· lạ")).toEqual({ section: null, label: "· lạ" });
  });
});

describe("groupBySection", () => {
  it("collects by section in first-appearance order and keeps plain groups flat", () => {
    const out = groupBySection([{ title: "Khách · A" }, { title: "Chung" }, { title: "Admin · B" }, { title: "Khách · C" }]);
    expect(out.map((e) => (e.kind === "section" ? `${e.name}:${e.items.map((i) => i.label).join(",")}` : `flat:${e.item.label}`))).toEqual(["Khách:A,C", "flat:Chung", "Admin:B"]);
  });
});

describe("foldSubSections", () => {
  it("folds a shared prefix only when at least two items share it", () => {
    const out = foldSubSections([{ label: "Kho - Nhập kho" }, { label: "Phòng" }, { label: "Kho - Xuất kho" }, { label: "Giá - Bảng giá" }]);
    expect(out.map((e) => (e.kind === "sub" ? `${e.name}:${e.items.map((i) => i.subLabel).join(",")}` : `flat:${e.item.label}`))).toEqual(["Kho:Nhập kho,Xuất kho", "flat:Phòng", "flat:Giá - Bảng giá"]);
  });
});

describe("display ordering", () => {
  it("removes numeric prefixes from flat and sectioned group titles", () => {
    expect(stripLeadingOrder("01 Tài khoản & đăng nhập khách")).toBe("Tài khoản & đăng nhập khách");
    expect(stripLeadingOrder("02. Chi nhánh")).toBe("Chi nhánh");
    expect(displayGroupTitle("CLIENT · 01 Tài khoản & đăng nhập khách")).toBe("CLIENT · Tài khoản & đăng nhập khách");
  });
});
