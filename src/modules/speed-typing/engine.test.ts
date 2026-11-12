import { describe, expect, it } from "vitest";
import { generateText, LEVELS, passed, seededRandom, speedRank } from "./content";
import { computeStats, consistency, createSession, finalize, pacePosition, recordSample, updateTyped } from "./engine";
import { keyForChar } from "./keyboard";

/** Gõ lần lượt từng trạng thái của ô nhập (mỗi phần tử là giá trị ô nhập sau một phím). */
function typeSequence(target: string, values: string[], start = 0, step = 200, mode: "char" | "word" = "char") {
  let session = createSession(target, mode);
  values.forEach((value, i) => {
    session = updateTyped(session, value, start + i * step);
  });
  return session;
}

const prefixes = (text: string) => Array.from({ length: text.length }, (_, i) => text.slice(0, i + 1));

describe("speed typing stats", () => {
  it("computes WPM, CPM and accuracy for a perfect run", () => {
    const target = "hello world";
    const session = typeSequence(target, prefixes(target), 0, 0);
    // 11 ký tự đúng trong đúng 6 giây → 11/5 từ / 0,1 phút = 22 WPM, 110 CPM
    const stats = computeStats({ ...session, startedAt: 0 }, 6000);
    expect(stats.wpm).toBeCloseTo(22);
    expect(stats.cpm).toBeCloseTo(110);
    expect(stats.accuracy).toBe(100);
    expect(stats.errors).toBe(0);
  });

  it("counts a corrected mistake against accuracy but not against WPM", () => {
    const target = "abcd";
    // gõ "abx", sang "abxd"?? không — gõ "abx" rồi gõ tiếp "abxd" mới chốt lỗi, sau đó xoá về "ab" và gõ lại đúng
    const session = typeSequence(target, ["a", "ab", "abx", "abxd", "abx", "ab", "abc", "abcd"]);
    const stats = computeStats(session, 6000);
    expect(stats.errors).toBe(1);
    expect(stats.correct).toBe(4);
    expect(stats.accuracy).toBeCloseTo(75);
    expect(session.missedKeys).toEqual({ c: 1 });
  });

  it("does not count Vietnamese Telex composition steps as errors (tone mark typed at the end of the word)", () => {
    const target = "chấm điểm";
    // Unikey (Telex) gõ "chaams ddieemr": dấu thanh được thêm SAU khi đã gõ phụ âm cuối.
    const steps = ["c", "ch", "cha", "châ", "châm", "chấm", "chấm ", "chấm d", "chấm đ", "chấm đi", "chấm điê", "chấm điêm", "chấm điểm"];
    const session = typeSequence(target, steps, 0, 200, "word");
    expect(finalize(session).committedErrors).toBe(0);
    expect(computeStats(finalize(session), 3000).accuracy).toBe(100);
    // Cùng chuỗi phím nhưng chốt theo ký tự sẽ bị tính lỗi oan — lý do tiếng Việt dùng chế độ "word".
    expect(typeSequence(target, steps, 0, 200, "char").committedErrors).toBeGreaterThan(0);
  });

  it("waits for the last Vietnamese word's tone mark, then completes", () => {
    const steps = ["n", "nh", "nhà", "nhà ", "nhà m", "nhà mơ", "nhà mơi"];
    const session = typeSequence("nhà mới", steps, 0, 200, "word");
    expect(session.complete).toBe(false); // đủ 7 ký tự nhưng "mơi" chưa có dấu sắc
    expect(updateTyped(session, "nhà mới", 2000).complete).toBe(true);
    expect(updateTyped(session, "nhà mơi ", 2000)).toMatchObject({ complete: true, committedErrors: 1 }); // nộp bằng dấu cách
    expect(typeSequence("abc", ["a", "ab", "abx"]).complete).toBe(true); // English: đủ ký tự là xong
  });

  it("still counts a real wrong word in Vietnamese mode once the word is finished", () => {
    const session = typeSequence("nhà mới", ["n", "nh", "nhà", "nhà ", "nhà m", "nhà mo", "nhà moi"], 0, 200, "word");
    expect(session.committedErrors).toBe(0);
    expect(finalize(session).committedErrors).toBe(1);
  });

  it("normalises decomposed Unicode from the input method", () => {
    const target = "Việt";
    const session = typeSequence(target, prefixes("Việt".normalize("NFD")).map((v) => v));
    expect(finalize(session).committedErrors).toBe(0);
  });

  it("finalises the last typed character when time is up", () => {
    const session = typeSequence("abc", ["a", "ax"]);
    expect(session.committedErrors).toBe(0);
    expect(finalize(session).committedErrors).toBe(1);
  });

  it("records one sample per second and measures consistency", () => {
    let session = typeSequence("abcdefghij", prefixes("abcdefghij"), 0, 300);
    session = recordSample(session, 1000);
    session = recordSample(session, 1500);
    session = recordSample(session, 2000);
    expect(session.samples.map((s) => s.second)).toEqual([1, 2]);
    expect(consistency([{ second: 1, wpm: 50, raw: 50, errors: 0 }, { second: 2, wpm: 50, raw: 50, errors: 0 }])).toBe(100);
    expect(consistency([{ second: 1, wpm: 20, raw: 20, errors: 0 }, { second: 2, wpm: 80, raw: 80, errors: 0 }])).toBeLessThan(50);
  });

  it("moves the target-speed ghost at the right pace", () => {
    expect(pacePosition(60, 60)).toBe(300); // 60 WPM = 300 ký tự/phút
    expect(pacePosition(40, 3)).toBe(10);
  });
});

describe("content and levels", () => {
  it("generates deterministic text of the requested length", () => {
    const a = generateText({ language: "vi", kind: "sentences", minLength: 400, seed: 7 });
    const b = generateText({ language: "vi", kind: "sentences", minLength: 400, seed: 7 });
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(400);
    expect(a).not.toMatch(/\s{2}/);
  });

  it("keeps the first level to short lowercase words", () => {
    const text = generateText({ language: "en", kind: "easy-words", minLength: 300, seed: 3 });
    expect(text.split(" ").every((w) => w.length <= 5 && w === w.toLowerCase())).toBe(true);
  });

  it("adds punctuation and numbers on request", () => {
    const text = generateText({ language: "vi", kind: "words", minLength: 2000, seed: 11, punctuation: true, numbers: true });
    expect(text).toMatch(/[,.?]/);
    expect(text).toMatch(/\d/);
    expect(text[0]).toBe(text[0].toLocaleUpperCase());
  });

  it("has increasing targets and a pass rule", () => {
    const easy = LEVELS[0];
    expect(passed(easy, 25, 95)).toBe(true);
    expect(passed(easy, 25, 80)).toBe(false);
    expect(LEVELS[LEVELS.length - 1].targetWpm).toBeGreaterThan(LEVELS[0].targetWpm);
    expect(speedRank(85).name).toBe("Siêu tốc");
  });

  it("produces a repeatable random sequence", () => {
    const r1 = seededRandom(42);
    const r2 = seededRandom(42);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
});

describe("virtual keyboard", () => {
  it("maps characters to keys and the opposite-hand Shift", () => {
    expect(keyForChar("a")).toEqual({ key: "a", shift: null });
    expect(keyForChar("A")).toEqual({ key: "a", shift: "ShiftRight" });
    expect(keyForChar("P")).toEqual({ key: "p", shift: "ShiftLeft" });
    expect(keyForChar("(")).toEqual({ key: "9", shift: "ShiftLeft" });
    expect(keyForChar("ấ")).toEqual({ key: "a", shift: null });
    expect(keyForChar("Đ")).toEqual({ key: "d", shift: "ShiftRight" });
    expect(keyForChar(" ")).toEqual({ key: " ", shift: null });
  });
});
