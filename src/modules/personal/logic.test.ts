import { describe, expect, it } from "vitest";
import { utcDate } from "../calculators/dates";
import { addItems, DISHES, fold, parseList, pickDish, sortNotes, streak, telHref, toggleDay } from "./logic";

describe("tiện ích cá nhân", () => {
  it("chuỗi ngày: hôm nay chưa làm thì vẫn giữ chuỗi của hôm qua, đứt một ngày thì về 0", () => {
    const today = utcDate(2027, 3, 1);
    expect(streak(["2027-02-27", "2027-02-28"], today)).toBe(2);
    expect(streak(["2027-02-27", "2027-02-28", "2027-03-01"], today)).toBe(3);
    expect(streak(["2027-02-27"], today)).toBe(0);
    expect(toggleDay(["2027-02-28"], "2027-02-28")).toEqual([]);
    expect(toggleDay([], "abc")).toEqual([]);
  });

  it("đi chợ: không thêm trùng món còn đang cần mua", () => {
    let n = 0;
    const items = addItems([{ id: "a", name: "Cà chua", done: false }, { id: "b", name: "gừng", done: true }], ["cà chua", "Gừng", " ", "tỏi"], () => String(n++));
    expect(items.map((i) => i.name)).toEqual(["Cà chua", "gừng", "Gừng", "tỏi"]);
  });

  it("gợi ý món khác món đang hiện", () => {
    const first = DISHES.find((d) => d.meal === "Chay")!;
    expect(pickDish("Chay", first.name, () => 0).name).not.toBe(first.name);
    expect(pickDish("Sáng", "", () => 0.999).meal).toBe("Sáng");
  });

  it("gọi điện, tìm không dấu, ghim ghi chú, dữ liệu hỏng", () => {
    expect(telHref("+84 912.345 678")).toBe("tel:+84912345678");
    expect(fold("Điện lực Đà Nẵng")).toBe("dien luc da nang");
    const note = (id: string, at: string, pinned = false) => ({ id, at, pinned, title: id, body: "" });
    expect(sortNotes([note("cu", "2027-01-01"), note("ghim", "2026-01-01", true), note("moi", "2027-02-01")]).map((x) => x.id)).toEqual(["ghim", "moi", "cu"]);
    expect(parseList("hỏng", "x", () => true)).toEqual([]);
    expect(parseList('{"x":[1,null,{"a":1}]}', "x", () => true)).toEqual([{ a: 1 }]);
  });
});
