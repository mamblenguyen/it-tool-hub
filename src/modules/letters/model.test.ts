import { describe, expect, it } from "vitest";
import { dayNumber, excerpt, letterIndexFor, MAX_BODY, parseLetters } from "./model";
import { LETTER_LIBRARY, interleave } from "./library";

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

describe("bộ thư của Hub", () => {
  const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

  it("đủ 999 thư, không trùng tiêu đề, không trùng nội dung", () => {
    expect(LETTER_LIBRARY).toHaveLength(999);
    expect(new Set(LETTER_LIBRARY.map((l) => fold(l.title))).size).toBe(999);
    expect(new Set(LETTER_LIBRARY.map((l) => fold(l.body))).size).toBe(999);
  });
  it("thư nào cũng có độ dài vừa phải và qua được bộ kiểm tra khi nhập", () => {
    for (const l of LETTER_LIBRARY) {
      expect(l.title.trim().length, "tiêu đề").toBeGreaterThan(2);
      expect(l.body.length, l.title).toBeGreaterThan(150);
      expect(l.body.length, l.title).toBeLessThan(1200);
      expect(l.body, l.title).not.toMatch(/["`]/);
    }
    const asText = LETTER_LIBRARY.map((l) => `# ${l.title}\n${l.body}`).join("\n---\n");
    const { letters, skipped } = parseLetters(asText);
    expect(skipped).toEqual([]);
    expect(letters).toHaveLength(999);
  });
  it("không có số liệu, tên sách hay nhắc tới AI", () => {
    const bad = LETTER_LIBRARY.filter((l) => /\b(AI|ChatGPT|Claude|Gemini|999)\b|thống kê|nghiên cứu cho thấy|%/.test(`${l.title} ${l.body}`));
    expect(bad.map((l) => l.title)).toEqual([]);
  });
  it("không có câu dài nào lặp lại ở hai thư khác nhau", () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    for (const l of LETTER_LIBRARY) {
      for (const sentence of l.body.split(/(?<=[.!?…])\s+|\n+/)) {
        const k = fold(sentence);
        if (k.split(" ").length < 7) continue;
        const first = seen.get(k);
        if (first && first !== l.title) dup.push(`${first} / ${l.title}`);
        seen.set(k, l.title);
      }
    }
    expect(dup).toEqual([]);
  });
  it("xếp xen kẽ: lần lượt mỗi mảng một thư, mảng ngắn hết trước thì bỏ qua", () => {
    const g = (n: string, c: number) => Array.from({ length: c }, (_, i) => ({ title: `${n}${i}`, body: "" }));
    expect(interleave([g("a", 3), g("b", 1), g("c", 2)]).map((l) => l.title)).toEqual(["a0", "b0", "c0", "a1", "c1", "a2"]);
    expect(interleave([])).toEqual([]);
  });
});
