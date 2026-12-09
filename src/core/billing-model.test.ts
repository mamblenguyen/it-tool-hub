import { describe, expect, it } from "vitest";
import { addPeriod, isLifetime, LIFETIME_END, planTools, priceFor, priceSummary, salePeriods } from "./billing-model";
import { TOOL_KEYS } from "./tools/registry";

const prices = (over: Partial<{ priceMonthly: number; priceYearly: number; priceLifetime: number }> = {}) => ({ priceMonthly: 0, priceYearly: 0, priceLifetime: 0, ...over });

describe("giá và cách mua", () => {
  it("giá theo từng cách mua", () => {
    const p = prices({ priceMonthly: 99_000, priceYearly: 990_000, priceLifetime: 1_990_000 });
    expect(priceFor(p, "MONTH")).toBe(99_000);
    expect(priceFor(p, "YEAR")).toBe(990_000);
    expect(priceFor(p, "LIFETIME")).toBe(1_990_000);
  });
  it("chỉ các cách có giá mới được bán, trọn đời xếp đầu", () => {
    expect(salePeriods(prices())).toEqual([]);
    expect(salePeriods(prices({ priceMonthly: 1, priceLifetime: 3 })).map((o) => o.period)).toEqual(["LIFETIME", "MONTH"]);
    expect(salePeriods(prices({ priceYearly: 2 })).map((o) => o.period)).toEqual(["YEAR"]);
  });
  it("tóm tắt giá để hiện ra; chưa bán thì null", () => {
    expect(priceSummary(prices())).toBeNull();
    expect(priceSummary(prices({ priceLifetime: 1_990_000 }))).toBe("1.990.000 ₫ trả một lần");
    expect(priceSummary(prices({ priceMonthly: 99_000, priceYearly: 990_000 }))).toBe("990.000 ₫ / năm · 99.000 ₫ / tháng");
  });
});

describe("hạn dùng", () => {
  it("trọn đời là hạn xa tới 9999 nên mọi chỗ so sánh ngày vẫn đúng", () => {
    const end = addPeriod(new Date("2026-12-09T00:00:00Z"), "LIFETIME");
    expect(end.getTime()).toBe(LIFETIME_END.getTime());
    expect(isLifetime(end)).toBe(true);
    expect(end > new Date("2100-01-01")).toBe(true);
    expect(isLifetime(addPeriod(new Date("2026-12-09T00:00:00Z"), "YEAR"))).toBe(false);
  });
  it("kết quả là bản sao: sửa kết quả không làm hỏng hằng số", () => {
    const end = addPeriod(new Date(), "LIFETIME");
    end.setUTCFullYear(2000);
    expect(LIFETIME_END.getUTCFullYear()).toBe(9999);
  });
});

describe("tool của gói", () => {
  it("gói trọn bộ gồm mọi tool trong registry, bỏ qua danh sách tool riêng", () => {
    expect(planTools({ allTools: true, tools: [] }).sort()).toEqual([...TOOL_KEYS].sort());
  });
  it("gói thường chỉ gồm các tool hợp lệ đã chọn", () => {
    expect(planTools({ allTools: false, tools: ["tasks", "khong-co-tool-nay", "news"] })).toEqual(["tasks", "news"]);
    expect(planTools({ allTools: false, tools: [] })).toEqual([]);
  });
});
