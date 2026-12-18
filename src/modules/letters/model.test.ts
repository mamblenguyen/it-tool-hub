import { describe, expect, it } from "vitest";
import { dayNumber, excerpt, letterIndexFor, MAX_BODY, parseLetters } from "./model";
import { DEFAULT_LETTERS } from "./defaults";

const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("chọn thư theo ngày", () => {
  it("mỗi ngày một thư, ngày kế tiếp là thư kế tiếp, hết vòng quay lại", () => {
    const n = 7;
    const a = letterIndexFor(day("2026-12-18"), n);
    expect(letterIndexFor(day("2026-12-19"), n)).toBe((a + 1) % n);
    expect(letterIndexFor(day("2026-12-18"), n)).toBe(a); // cùng ngày cùng thư
    const seen = new Set(Array.from({ length: n }, (_, i) => letterIndexFor(new Date(day("2026-12-18").getTime() + i * 86_400_000), n)));
    expect(seen.size).toBe(n);
  });
  it("chưa có thư thì -1; chỉ một thư thì luôn là thư đó; ngày trước năm 1970 vẫn hợp lệ", () => {
    expect(letterIndexFor(day("2026-12-18"), 0)).toBe(-1);
    expect(letterIndexFor(day("2026-12-18"), 1)).toBe(0);
    const i = letterIndexFor(day("1969-12-31"), 5);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(5);
    expect(dayNumber(day("1970-01-02"))).toBe(1);
  });
});

describe("nhập nhiều thư", () => {
  it("tách theo dòng ---, đọc tiêu đề và người viết", () => {
    const text = "# Thư một\nNội dung thư số một đủ dài để hợp lệ.\n— Người A\n---\nThư không có tiêu đề nhưng đủ dài để hợp lệ.\n  ---  \n# Thư ba\nThư thứ ba cũng có nội dung đầy đủ.";
    const { letters, skipped } = parseLetters(text);
    expect(skipped).toEqual([]);
    expect(letters).toEqual([
      { title: "Thư một", body: "Nội dung thư số một đủ dài để hợp lệ.", author: "Người A" },
      { title: "", body: "Thư không có tiêu đề nhưng đủ dài để hợp lệ.", author: "" },
      { title: "Thư ba", body: "Thư thứ ba cũng có nội dung đầy đủ.", author: "" },
    ]);
  });
  it("chịu được xuống dòng kiểu Windows, bỏ qua khối trống, báo thư quá ngắn hoặc quá dài", () => {
    const text = `Thư hợp lệ có đủ chữ để qua kiểm tra.\r\n---\r\n\r\n---\r\nNgắn\r\n---\r\n${"x".repeat(MAX_BODY + 1)}`;
    const { letters, skipped } = parseLetters(text);
    expect(letters).toHaveLength(1);
    expect(skipped.map((s) => s.index)).toEqual([3, 4]);
    expect(skipped[0].reason).toContain("quá ngắn");
    expect(skipped[1].reason).toContain("quá dài");
  });
  it("dòng có dấu gạch ngang giữa câu không bị coi là người viết", () => {
    const { letters } = parseLetters("Hôm nay trời đẹp - tôi đi dạo một vòng quanh hồ.\nNgày mai nữa.");
    expect(letters[0].author).toBe("");
    expect(letters[0].body).toContain("Ngày mai nữa.");
  });
  it("trích đoạn cắt ở ranh giới từ", () => {
    expect(excerpt("Ngắn thôi")).toBe("Ngắn thôi");
    const e = excerpt("một hai ba bốn năm sáu bảy tám chín mười ".repeat(10), 50);
    expect(e.endsWith("…")).toBe(true);
    expect(e.length).toBeLessThanOrEqual(51);
  });
});

describe("bộ thư mẫu", () => {
  it("đủ 30 thư, không trùng tiêu đề, mỗi thư đủ dài và không quá dài", () => {
    expect(DEFAULT_LETTERS).toHaveLength(30);
    expect(new Set(DEFAULT_LETTERS.map((l) => l.title)).size).toBe(30);
    for (const l of DEFAULT_LETTERS) {
      expect(l.body.length, l.title).toBeGreaterThan(150);
      expect(l.body.length, l.title).toBeLessThan(1200);
    }
  });
});
