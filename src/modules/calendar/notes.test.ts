import { describe, expect, it } from "vitest";
import { defaults, doneChange, dueAt, dueReminders, isDone, mergeNotes, notesOn, occursOn, parseCalendar, withoutFired, type Note } from "./notes";
import { monthGrid } from "./grid";
import { marksFor } from "./holidays";
import { solarToLunar } from "./lunar";

const note = (over: Partial<Note> = {}): Note => ({ id: "a", date: "2026-12-03", text: "Họp", time: "09:30", notify: true, done: false, category: "normal", doneOn: [], ...over });
const ids = (list: { note: Note }[]) => list.map((r) => r.note.id);

describe("dueReminders", () => {
  it("fires at the set time, once", () => {
    const n = note();
    expect(dueReminders([n], {}, new Date(2026, 11, 3, 9, 29))).toEqual([]);
    expect(ids(dueReminders([n], {}, new Date(2026, 11, 3, 9, 30)))).toEqual(["a"]);
    expect(dueReminders([n], { a: true }, new Date(2026, 11, 3, 9, 31))).toEqual([]);
  });
  it("uses 08:00 when no time is set", () => {
    const n = note({ time: null });
    expect(dueAt(n).getHours()).toBe(8);
    expect(ids(dueReminders([n], {}, new Date(2026, 11, 3, 8, 0)))).toEqual(["a"]);
  });
  it("skips done, silent and long-overdue notes", () => {
    const now = new Date(2026, 11, 3, 12, 0);
    expect(dueReminders([note({ done: true })], {}, now)).toEqual([]);
    expect(dueReminders([note({ notify: false })], {}, now)).toEqual([]);
    expect(dueReminders([note({ date: "2026-11-30" })], {}, now)).toEqual([]);
  });
  it("reminds a daily task every day, tracked per day", () => {
    const daily = note({ id: "d", category: "daily", date: "2026-12-01", time: "07:00" });
    const day3 = new Date(2026, 11, 3, 7, 0);
    expect(dueReminders([daily], {}, day3).map((r) => r.key)).toContain("d@2026-12-03");
    expect(dueReminders([daily], { "d@2026-12-03": true }, new Date(2026, 11, 3, 7, 5)).map((r) => r.key)).not.toContain("d@2026-12-03");
    // hôm sau lại nhắc
    expect(dueReminders([daily], { "d@2026-12-03": true }, new Date(2026, 11, 4, 7, 0)).map((r) => r.key)).toContain("d@2026-12-04");
    // đã tick xong hôm nay thì không nhắc
    expect(dueReminders([{ ...daily, doneOn: ["2026-12-03"] }], {}, day3).map((r) => r.key)).not.toContain("d@2026-12-03");
    // việc hằng ngày của hôm qua (đã quá giờ) không bị nhắc bù khi mở máy hôm sau
    expect(dueReminders([daily], {}, new Date(2026, 11, 4, 6, 0))).toEqual([]);
    // chưa đến ngày bắt đầu
    expect(dueReminders([daily], {}, new Date(2026, 11, 1, 7, 0)).map((r) => r.key)).toEqual(["d@2026-12-01"]);
    expect(dueReminders([{ ...daily, date: "2026-12-10" }], {}, day3)).toEqual([]);
  });
});

describe("daily tasks", () => {
  it("occur from the start date onwards and track done per day", () => {
    const d = note({ category: "daily", date: "2026-12-01" });
    expect(occursOn(d, "2026-11-30")).toBe(false);
    expect(occursOn(d, "2026-12-01")).toBe(true);
    expect(occursOn(d, "2027-03-09")).toBe(true);
    const ticked = { ...d, ...doneChange(d, "2026-12-03", true) };
    expect(isDone(ticked, "2026-12-03")).toBe(true);
    expect(isDone(ticked, "2026-12-04")).toBe(false);
    expect(isDone({ ...ticked, ...doneChange(ticked, "2026-12-03", false) }, "2026-12-03")).toBe(false);
  });
  it("one-off notes keep using the done flag", () => {
    const n = note();
    expect(doneChange(n, "2026-12-03", true)).toEqual({ done: true });
    expect(isDone({ ...n, done: true }, "2026-12-09")).toBe(true);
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
  it("upgrades notes saved before categories existed", () => {
    const old = { id: "o", date: "2026-12-03", text: "cũ", time: null, notify: false, done: false };
    const data = parseCalendar(JSON.stringify({ version: 1, notes: [old, { ...old, id: "p", category: "bogus" }, { ...old, id: "q", category: "important" }], fired: {}, opacity: 0.5 }));
    expect(data.notes.map((n) => n.category)).toEqual(["normal", "normal", "important"]);
    expect(data.notes[0].doneOn).toEqual([]);
  });
  it("keeps the saved theme, and falls back to the default for old or unknown values", () => {
    const base = { version: 1, notes: [], fired: {}, opacity: 0.5 };
    expect(parseCalendar(JSON.stringify(base)).theme).toBe("matrix");
    expect(parseCalendar(JSON.stringify(base)).wallpaper).toBe(true);
    expect(parseCalendar(JSON.stringify({ ...base, theme: "aurora", wallpaper: false }))).toMatchObject({ theme: "aurora", wallpaper: false });
    expect(parseCalendar(JSON.stringify({ ...base, theme: "nope" })).theme).toBe("matrix");
    expect(parseCalendar(JSON.stringify(base)).desktopWallpaper).toBe(false);
    expect(parseCalendar(JSON.stringify({ ...base, desktopWallpaper: true })).desktopWallpaper).toBe(true);
  });
  it("prunes stale per-day reminder markers", () => {
    const raw = JSON.stringify({ version: 1, notes: [note({ id: "d", category: "daily" })], fired: { "d@2026-12-03": true, "d@2026-10-01": true, "ghost@2026-12-03": true }, opacity: 0.5 });
    expect(Object.keys(parseCalendar(raw, new Date(2026, 11, 3)).fired)).toEqual(["d@2026-12-03"]);
  });
});

describe("notes helpers", () => {
  it("sorts a day's notes by priority then time and merges imports by id", () => {
    const list = [
      note({ id: "1", time: "10:00", text: "b" }),
      note({ id: "2", time: null, text: "a" }),
      note({ id: "3", date: "2026-12-04" }),
      note({ id: "4", category: "important", time: "18:00" }),
      note({ id: "5", category: "daily", date: "2026-12-01", time: "06:00" }),
    ];
    expect(notesOn(list, "2026-12-03").map((n) => n.id)).toEqual(["4", "2", "1", "5"]);
    expect(notesOn(list, "2026-12-04").map((n) => n.id)).toEqual(["3", "5"]);
    const merged = mergeNotes({ ...defaults(), notes: list }, { ...defaults(), notes: [note({ id: "1", text: "đã sửa" }), note({ id: "9" })] });
    expect(merged.notes.map((n) => n.id).sort()).toEqual(["1", "2", "3", "4", "5", "9"]);
    expect(merged.notes.find((n) => n.id === "1")?.text).toBe("đã sửa");
  });
  it("withoutFired clears every marker of one note", () => {
    expect(withoutFired({ a: true, "a@2026-12-03": true, b: true, "ab@2026-12-03": true }, "a")).toEqual({ b: true, "ab@2026-12-03": true });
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

describe("themes", () => {
  it("every theme has a wallpaper file and valid colours", async () => {
    const { THEMES, THEME_IDS, TOPIC_IDS, themesOf } = await import("./themes");
    for (const topic of TOPIC_IDS) expect(themesOf(topic).length).toBeGreaterThanOrEqual(4);
    const { existsSync } = await import("node:fs");
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      expect(t.id).toBe(id);
      expect(existsSync(`public${t.wallpaper}`)).toBe(true);
      for (const c of [t.primary, t.secondary, t.danger, t.warn, t.accent, t.ink, t.bg]) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
