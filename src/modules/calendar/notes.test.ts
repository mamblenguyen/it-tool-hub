import { describe, expect, it } from "vitest";
import { defaults, dueAt, dueReminders, mergeNotes, notesOn, parseCalendar, type Note } from "./notes";
import { monthGrid } from "./grid";
import { marksFor } from "./holidays";
import { solarToLunar } from "./lunar";

const note = (over: Partial<Note> = {}): Note => ({ id: "a", date: "2026-12-03", text: "Họp", time: "09:30", notify: true, done: false, ...over });

describe("dueReminders", () => {
  it("fires at the set time, once", () => {
    const n = note();
    expect(dueReminders([n], {}, new Date(2026, 11, 3, 9, 29))).toEqual([]);
    expect(dueReminders([n], {}, new Date(2026, 11, 3, 9, 30))).toEqual([n]);
    expect(dueReminders([n], { a: true }, new Date(2026, 11, 3, 9, 31))).toEqual([]);
  });
  it("uses 08:00 when no time is set", () => {
    const n = note({ time: null });
    expect(dueAt(n).getHours()).toBe(8);
    expect(dueReminders([n], {}, new Date(2026, 11, 3, 8, 0))).toEqual([n]);
  });
  it("skips done, silent and long-overdue notes", () => {
    const now = new Date(2026, 11, 3, 12, 0);
    expect(dueReminders([note({ done: true })], {}, now)).toEqual([]);
    expect(dueReminders([note({ notify: false })], {}, now)).toEqual([]);
    expect(dueReminders([note({ date: "2026-11-30" })], {}, now)).toEqual([]);
  });
});

describe("parseCalendar", () => {
  it("recovers from garbage and drops invalid notes", () => {
    expect(parseCalendar("{oops")).toEqual(defaults());
    expect(parseCalendar(null)).toEqual(defaults());
    const raw = JSON.stringify({ version: 1, notes: [note(), { id: "x", date: "bad", text: "t" }, { id: "y", date: "2026-01-01", text: "  " }], fired: { a: true, gone: true }, opacity: 7 });
    const data = parseCalendar(raw);
    expect(data.notes.map((n) => n.id)).toEqual(["a"]);
    expect(data.fired).toEqual({ a: true });
    expect(data.opacity).toBe(defaults().opacity);
  });
});

describe("notes helpers", () => {
  it("sorts a day's notes by time and merges imports by id", () => {
    const list = [note({ id: "1", time: "10:00", text: "b" }), note({ id: "2", time: null, text: "a" }), note({ id: "3", date: "2026-12-04" })];
    expect(notesOn(list, "2026-12-03").map((n) => n.id)).toEqual(["2", "1"]);
    const merged = mergeNotes({ ...defaults(), notes: list }, { ...defaults(), notes: [note({ id: "1", text: "đã sửa" }), note({ id: "9" })] });
    expect(merged.notes.map((n) => n.id).sort()).toEqual(["1", "2", "3", "9"]);
    expect(merged.notes.find((n) => n.id === "1")?.text).toBe("đã sửa");
  });
});

describe("monthGrid", () => {
  it("starts on Monday and always has 42 cells", () => {
    const grid = monthGrid(2026, 12); // 1/12/2026 là thứ Ba
    expect(grid).toHaveLength(42);
    expect(grid[0]).toMatchObject({ key: "2026-11-30", inMonth: false, dow: 0 });
    expect(grid[1]).toMatchObject({ key: "2026-12-01", inMonth: true });
    expect(grid[6].dow).toBe(6);
  });
});

describe("marksFor", () => {
  it("marks solar and lunar holidays and Giao thừa", () => {
    const at = (y: number, m: number, d: number) => marksFor(m, d, solarToLunar(d, m, y), solarToLunar(d + 1, m, y)).map((x) => x.label);
    expect(at(2026, 9, 2)).toContain("Quốc khánh");
    expect(at(2025, 10, 6)).toContain("Tết Trung thu");
    expect(at(2024, 4, 18)).toContain("Giỗ Tổ Hùng Vương");
    expect(at(2026, 2, 17)).toContain("Mùng 1 Tết");
    expect(at(2026, 2, 16)).toContain("Giao thừa");
  });
});
