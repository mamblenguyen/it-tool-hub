import { describe, expect, it } from "vitest";
import { contrast, harmonies, hslToRgb, parseHex, parseHsl, parseRgb, readableText, rgbToHsl, shades, toHex } from "./color";

describe("bộ chọn màu", () => {
  it("đọc HEX 3 và 6 ký tự, có hoặc không dấu #", () => {
    expect(parseHex("#1d4ed8")).toEqual({ r: 29, g: 78, b: 216 });
    expect(parseHex("fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex("#12")).toBeNull();
    expect(parseHex("zzzzzz")).toBeNull();
  });
  it("HEX ↔ RGB ↔ HSL khớp với giá trị chuẩn", () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 29, g: 78, b: 216 })).toEqual({ h: 224, s: 76, l: 48 });
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toEqual({ h: 0, s: 0, l: 50 });
    expect(hslToRgb({ h: 120, s: 100, l: 50 })).toEqual({ r: 0, g: 255, b: 0 });
    // HSL làm tròn số nguyên nên đổi về chỉ gần đúng (sai số ≤ 1 mỗi kênh)
    expect(toHex(hslToRgb({ h: 224, s: 76, l: 48 }))).toBe("#1d4fd7");
    expect(toHex({ r: 300, g: -5, b: 7.4 })).toBe("#ff0007");
  });
  it("đọc rgb() và hsl() gõ tay, từ chối giá trị ngoài khoảng", () => {
    expect(parseRgb("rgb(29, 78, 216)")).toEqual({ r: 29, g: 78, b: 216 });
    expect(parseRgb("29 78 216")).toEqual({ r: 29, g: 78, b: 216 });
    expect(parseRgb("256, 0, 0")).toBeNull();
    expect(parseHsl("hsl(224, 76%, 48%)")).toEqual({ h: 224, s: 76, l: 48 });
    expect(parseHsl("224 76 48")).toEqual({ h: 224, s: 76, l: 48 });
    expect(parseHsl("400, 10, 10")).toBeNull();
  });
  it("độ tương phản và chọn chữ đọc được", () => {
    expect(contrast({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBe(21);
    expect(readableText({ r: 255, g: 255, b: 255 })).toBe("#000000");
    expect(readableText({ r: 10, g: 20, b: 60 })).toBe("#ffffff");
  });
  it("phối màu và sắc độ", () => {
    const h = harmonies({ r: 255, g: 0, b: 0 });
    expect(h["Bổ sung"]).toEqual(["#ff0000", "#00ffff"]);
    expect(h["Bộ ba"]).toHaveLength(3);
    expect(shades({ r: 29, g: 78, b: 216 })).toHaveLength(9);
  });
});
