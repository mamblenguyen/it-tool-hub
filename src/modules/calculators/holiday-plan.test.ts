import { describe, expect, it } from "vitest";
import { breaks, bridge } from "./holiday-plan";

describe("lịch nghỉ lễ", () => {
  const list = breaks(2027);

  it("gom ngày lễ, nghỉ bù và cuối tuần thành từng đợt", () => {
    const tet = list.find((b) => b.names.includes("Tết Nguyên đán"))!;
    expect(tet.from).toBe("2027-02-04");
    expect(tet.days).toBeGreaterThanOrEqual(7);
    expect(list.every((b) => b.days >= 1 && b.from <= b.to)).toBe(true);
    expect(list.some((b) => b.names.includes("Quốc khánh"))).toBe(true);
  });

  it("gợi ý xin phép chỉ khi được nghỉ dài hơn và không quá 2 ngày", () => {
    for (const b of list) {
      const s = bridge(b);
      if (!s) continue;
      expect(s.leave.length).toBeLessThanOrEqual(2);
      expect(s.days).toBeGreaterThan(b.days + s.leave.length);
    }
    // 24/11/2027 là Thứ tư: xin 2 ngày cùng tuần thì nghỉ liền 5 ngày
    const culture = list.find((x) => x.names.includes("Ngày Văn hóa Việt Nam"))!;
    expect(bridge(culture)).toMatchObject({ leave: ["2027-11-22", "2027-11-23"], from: "2027-11-20", to: "2027-11-24", days: 5 });
  });
});
