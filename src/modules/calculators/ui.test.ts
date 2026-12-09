import { describe, expect, it } from "vitest";
import { num } from "./ui";

describe("đọc số người dùng gõ", () => {
  it("hiểu cả dấu chấm ngăn nghìn và dấu phẩy thập phân kiểu Việt Nam", () => {
    expect(num("100.000.000")).toBe(100_000_000);
    expect(num("5.000")).toBe(5000);
    expect(num("1,5")).toBe(1.5);
    expect(num("1.5")).toBe(1.5);
    expect(num("1.234,5")).toBe(1234.5);
    expect(num(" 8,25 ")).toBe(8.25);
    expect(num("1 000")).toBe(1000);
  });
  it("rỗng hoặc sai là NaN", () => {
    expect(num("")).toBeNaN();
    expect(num("abc")).toBeNaN();
    expect(num("1,2,3")).toBeNaN();
  });
});
