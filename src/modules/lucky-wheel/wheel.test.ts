import { describe, expect, it } from "vitest";
import { MAX_ITEMS, indexAt, parseItems, pickIndex, secureRandom, sliceColors, splitTeams, targetAngle } from "./wheel";

describe("vòng quay may mắn", () => {
  it("tách danh sách theo dòng, bỏ dòng trống, giới hạn số mục", () => {
    expect(parseItems("An\n  Bình \r\n\nChi\n")).toEqual(["An", "Bình", "Chi"]);
    expect(parseItems("")).toEqual([]);
    expect(parseItems(Array.from({ length: 100 }, (_, i) => `m${i}`).join("\n"))).toHaveLength(MAX_ITEMS);
  });

  it("số ngẫu nhiên nằm trong [0,1) và mục nào cũng có thể trúng", () => {
    for (let i = 0; i < 200; i++) {
      const r = secureRandom();
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
    expect(pickIndex(5, 0)).toBe(0);
    expect(pickIndex(5, 0.999999)).toBe(4);
    expect(pickIndex(1, 0.5)).toBe(0);
  });

  it("chọn đều: 10.000 lần chọn 4 mục, mỗi mục xấp xỉ 25%", () => {
    const count = [0, 0, 0, 0];
    for (let i = 0; i < 10_000; i++) count[pickIndex(4)]++;
    for (const c of count) {
      expect(c).toBeGreaterThan(2200);
      expect(c).toBeLessThan(2800);
    }
  });

  it("góc quay cuối đưa đúng mục lên dưới mũi tên, quay xuôi chiều và đủ số vòng", () => {
    for (const n of [2, 3, 5, 8, 13, 60]) {
      for (let i = 0; i < n; i++) {
        for (const current of [0, 123.4, 720, 1000]) {
          const a = targetAngle(i, n, current, 5);
          expect(a).toBeGreaterThan(current + 4 * 360);
          expect(indexAt(a, n), `n=${n} i=${i} từ ${current}`).toBe(i);
        }
      }
    }
  });

  it("lệch nhẹ khỏi tâm mục vẫn nằm trong mục đó", () => {
    for (const j of [-0.4, 0, 0.4]) expect(indexAt(targetAngle(3, 7, 50, 4, j), 7)).toBe(3);
  });

  it("không có hai múi kề nhau cùng màu", () => {
    for (let n = 2; n <= 30; n++) {
      const c = sliceColors(n);
      for (let i = 0; i < n; i++) expect(c[i], `n=${n} i=${i}`).not.toBe(c[(i + 1) % n]);
    }
  });

  it("chia đội đều, đủ người, không trùng", () => {
    const people = ["A", "B", "C", "D", "E", "F", "G"];
    const teams = splitTeams(people, 3);
    expect(teams).toHaveLength(3);
    expect(teams.flat().sort()).toEqual([...people].sort());
    const sizes = teams.map((t) => t.length).sort();
    expect(sizes[sizes.length - 1] - sizes[0]).toBeLessThanOrEqual(1);
    expect(splitTeams(["A"], 5)).toEqual([["A"]]);
  });
});
