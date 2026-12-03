import { describe, expect, it } from "vitest";
import { canChiYear, solarToLunar } from "./lunar";

describe("solarToLunar", () => {
  it.each([
    // mùng 1 Tết các năm
    [2024, 2, 10, { day: 1, month: 1, year: 2024, leap: false }],
    [2025, 1, 29, { day: 1, month: 1, year: 2025, leap: false }],
    [2026, 2, 17, { day: 1, month: 1, year: 2026, leap: false }],
    // 30 Tết (giao thừa) 2024 và 29 Tết (tháng thiếu) liền trước Tết 2025
    [2024, 2, 9, { day: 30, month: 12, year: 2023, leap: false }],
    [2025, 1, 28, { day: 29, month: 12, year: 2024, leap: false }],
    // Rằm tháng 8 (Trung thu)
    [2025, 10, 6, { day: 15, month: 8, year: 2025, leap: false }],
    [2024, 9, 17, { day: 15, month: 8, year: 2024, leap: false }],
    // 10/3 âm (Giỗ Tổ Hùng Vương)
    [2024, 4, 18, { day: 10, month: 3, year: 2024, leap: false }],
    // tháng 2 nhuận năm 2023 bắt đầu ngày 22/3/2023
    [2023, 3, 22, { day: 1, month: 2, year: 2023, leap: true }],
    [2023, 3, 21, { day: 30, month: 2, year: 2023, leap: false }],
    // dương lịch tháng 1 vẫn thuộc năm âm trước
    [2025, 1, 1, { day: 2, month: 12, year: 2024, leap: false }],
  ])("%i-%i-%i", (y, m, d, expected) => {
    expect(solarToLunar(d, m, y)).toEqual(expected);
  });
});

describe("canChiYear", () => {
  it("names lunar years", () => {
    expect(canChiYear(2024)).toBe("Giáp Thìn");
    expect(canChiYear(2025)).toBe("Ất Tỵ");
    expect(canChiYear(2026)).toBe("Bính Ngọ");
  });
});
