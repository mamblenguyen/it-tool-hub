import { describe, expect, it } from "vitest";
import { AUDIENCES, fillWish, OCCASIONS, tetName, WISHES } from "./greetings";

describe("lời chúc", () => {
  it("dịp nào, người nhận nào cũng có lời chúc, không còn chỗ trống sau khi điền", () => {
    for (const o of OCCASIONS)
      for (const a of AUDIENCES) {
        const list = WISHES[o.id][a.id];
        expect(list.length).toBeGreaterThanOrEqual(2);
        for (const t of list) expect(fillWish(t, a.call, "Đinh Mùi")).not.toMatch(/[{}]/);
      }
  });

  it("viết hoa đầu câu", () => {
    expect(fillWish("{ten} ơi. {ten} nhé!", "mẹ", "")).toBe("Mẹ ơi. Mẹ nhé!");
  });

  it("tên năm của Tết sắp tới", () => {
    expect(tetName(new Date(Date.UTC(2026, 11, 23)))).toBe("Đinh Mùi");
    expect(tetName(new Date(Date.UTC(2027, 0, 15)))).toBe("Đinh Mùi");
    expect(tetName(new Date(Date.UTC(2027, 5, 1)))).toBe("Mậu Thân");
  });
});
