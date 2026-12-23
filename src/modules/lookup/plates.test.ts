import { describe, expect, it } from "vitest";
import { findProvinces, lookupPlate, PLATE_PROVINCES } from "./plates";
import { PROVINCES } from "./power";

/** Bảng mã đối chiếu từ luatvietnam (Thông tư 51/2025/TT-BCA), chép riêng để bắt lỗi gõ nhầm. */
const PUBLISHED =
  "68,67|99,98|69,94|65,83,95|11|43,92|47,78|27|60,39,93|66,63|81,77|29,30,31,32,33,40|38|15,16,34|89,17|79,85|25|49,48,86|12|24,21|37|35,18,90|19,28,88|76,82|14|74,73|26|70,62|20,97|36|75|41,50,51,52,53,54,55,56,57,58,59,61,72|22,23|64,71,84";

describe("biển số xe", () => {
  it("đủ 34 tỉnh, khớp danh sách tỉnh của tra lịch cắt điện", () => {
    expect(PLATE_PROVINCES.map((p) => p.name)).toEqual(PROVINCES.map((p) => p.province));
  });

  it("mã của từng tỉnh khớp bảng đã công bố, không mã nào trùng", () => {
    const key = (codes: number[]) => [...codes].sort((a, b) => a - b).join(",");
    expect(PLATE_PROVINCES.map((p) => key(p.codes)).sort()).toEqual(PUBLISHED.split("|").map((g) => key(g.split(",").map(Number))).sort());
    const all = PLATE_PROVINCES.flatMap((p) => p.codes);
    expect(new Set(all).size).toBe(all.length);
  });

  it("đọc được nhiều cách viết biển", () => {
    expect(lookupPlate("51f-123.45")).toMatchObject({ province: "TP. Hồ Chí Minh", former: "TP. Hồ Chí Minh" });
    expect(lookupPlate("61A 000.11")).toMatchObject({ province: "TP. Hồ Chí Minh", former: "Bình Dương" });
    expect(lookupPlate("59-X1 234.56")).toMatchObject({ code: 59 });
    expect(lookupPlate("34")).toMatchObject({ province: "Hải Phòng", former: "Hải Dương" });
    expect(lookupPlate("29NN12345")).toMatchObject({ province: "Hà Nội", series: expect.stringContaining("NN:") });
    expect(lookupPlate("80A-001.01")).toMatchObject({ kind: "central" });
    expect(lookupPlate("TM 12-34")).toEqual({ kind: "military" });
    expect(lookupPlate("13")).toEqual({ kind: "unknown", code: 13 });
    expect(lookupPlate("5")).toBeNull();
    expect(lookupPlate("abc")).toBeNull();
  });

  it("tìm theo tên tỉnh cũ, không dấu", () => {
    expect(findProvinces("binh duong").map((p) => p.name)).toEqual(["TP. Hồ Chí Minh"]);
    expect(findProvinces("Sài Gòn").map((p) => p.name)).toEqual(["TP. Hồ Chí Minh"]);
    expect(findProvinces("")).toHaveLength(34);
  });
});
