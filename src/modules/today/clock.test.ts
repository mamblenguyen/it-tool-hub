import { describe, expect, it } from "vitest";
import { partOfDay, vnClock } from "./LiveClock";

const at = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

describe("đồng hồ giờ Việt Nam", () => {
  it("đổi từ giây UTC sang giờ Việt Nam (UTC+7)", () => {
    expect(vnClock(at("2026-12-18T00:00:00Z"))).toEqual({ h: 7, m: 0, s: 0 });
    expect(vnClock(at("2026-12-18T10:05:09Z"))).toEqual({ h: 17, m: 5, s: 9 });
    expect(vnClock(at("2026-12-18T16:59:59Z"))).toEqual({ h: 23, m: 59, s: 59 });
  });
  it("sang ngày mới đúng lúc 17:00 UTC", () => {
    expect(vnClock(at("2026-12-18T17:00:00Z"))).toEqual({ h: 0, m: 0, s: 0 });
  });
  it("giây âm (trước 1970) vẫn ra giờ hợp lệ", () => {
    const c = vnClock(-1);
    expect(c.h).toBeGreaterThanOrEqual(0);
    expect(c.h).toBeLessThan(24);
    expect(c).toEqual({ h: 6, m: 59, s: 59 });
  });
  it("gọi tên buổi trong ngày", () => {
    expect([0, 4, 5, 10, 11, 12, 13, 17, 18, 21, 22, 23].map(partOfDay)).toEqual(["Khuya", "Khuya", "Buổi sáng", "Buổi sáng", "Buổi trưa", "Buổi trưa", "Buổi chiều", "Buổi chiều", "Buổi tối", "Buổi tối", "Đêm khuya", "Đêm khuya"]);
  });
});
