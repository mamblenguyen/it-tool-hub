import { describe, expect, it } from "vitest";
import { toIso, utcDate } from "./dates";
import { annualLeave, countWorkdays, holidays, withCompensation } from "./workdays";
import { formatInZone, offsetMinutes, zonedToUtc } from "./timezones";
import { dueCards, parseCards, parseLibrary, review } from "../flashcards/logic";
import { parseBook, status, warrantyEnd } from "../do-dung/logic";

describe("ngày công", () => {
  it("2027 có đủ 13 ngày lễ, đúng lịch Tết và Quốc khánh đã công bố", () => {
    const list = holidays(2027);
    expect(list).toHaveLength(13);
    expect(list.filter((h) => h.name === "Tết Nguyên đán").map((h) => h.date)).toEqual(["2027-02-04", "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10"]);
    expect(list.map((h) => h.date)).toEqual(expect.arrayContaining(["2027-04-16", "2027-07-27", "2027-09-03", "2027-11-24"]));
  });
  it("2025 chưa có 24/11 và 27/7", () => {
    expect(holidays(2025)).toHaveLength(11);
  });
  it("lễ rơi vào cuối tuần được nghỉ bù ngày làm việc kế tiếp", () => {
    // 1/5/2027 là thứ Bảy
    expect(withCompensation([{ date: "2027-05-01", name: "1/5" }], "sat-sun").at(-1)!.date).toBe("2027-05-03");
    expect(withCompensation([{ date: "2027-05-01", name: "1/5" }], "sun")).toHaveLength(1);
  });
  it("đếm ngày làm việc tính cả hai đầu", () => {
    const r = countWorkdays(utcDate(2027, 4, 26), utcDate(2027, 5, 9), "sat-sun")!;
    // nghỉ 30/4 (thứ Sáu) và 3/5 (bù 1/5)
    expect(r).toMatchObject({ total: 14, workdays: 8, weekend: 4 });
    expect(countWorkdays(utcDate(2027, 3, 1), utcDate(2027, 3, 7), "sat-half")!.workdays).toBe(5.5);
    expect(countWorkdays(utcDate(2027, 3, 1), utcDate(2027, 3, 7), "sun", ["2027-03-02"])!.workdays).toBe(5);
    expect(countWorkdays(utcDate(2027, 3, 2), utcDate(2027, 3, 1), "sun")).toBeNull();
  });
  it("ngày phép năm", () => {
    expect(annualLeave(12, 0, 6)!.days).toBe(6);
    expect(annualLeave(12, 11, 0)).toEqual({ bonus: 2, days: 14 });
    expect(annualLeave(12, 0, 0)).toBeNull();
  });
});

describe("múi giờ", () => {
  it("đổi giờ Việt Nam sang nơi khác, có giờ mùa hè", () => {
    const winter = zonedToUtc("2027-01-15T20:00", "Asia/Ho_Chi_Minh")!;
    expect(formatInZone(winter, "America/New_York")).toMatchObject({ date: "2027-01-15", time: "08:00" });
    expect(offsetMinutes("America/New_York", new Date("2027-07-01T00:00:00Z"))).toBe(-240);
    expect(formatInZone(zonedToUtc("2027-07-01T09:00", "Asia/Tokyo")!, "Asia/Ho_Chi_Minh").time).toBe("07:00");
    expect(zonedToUtc("abc", "UTC")).toBeNull();
  });
});

describe("thẻ ghi nhớ", () => {
  it("đọc danh sách dán vào", () => {
    expect(parseCards("apple = quả táo\ncat | con mèo\ndog - con chó\nwell-known\tnổi tiếng\nkhông tách được")).toEqual([
      { front: "apple", back: "quả táo" },
      { front: "cat", back: "con mèo" },
      { front: "dog", back: "con chó" },
      { front: "well-known", back: "nổi tiếng" },
    ]);
  });
  it("nhớ thì giãn ngày ôn, quên thì về đầu", () => {
    const today = utcDate(2027, 1, 1);
    const card = { id: "a", front: "a", back: "b", box: 0, due: "" };
    const once = review(card, true, today);
    expect(once).toMatchObject({ box: 1, due: "2027-01-02" });
    expect(review(once, true, today)).toMatchObject({ box: 2, due: "2027-01-03" });
    expect(review({ ...card, box: 5 }, true, today)).toMatchObject({ box: 5, due: "2027-01-17" });
    expect(review(once, false, today)).toMatchObject({ box: 0, due: toIso(today) });
    expect(dueCards({ id: "d", name: "d", cards: [card, once] }, today)).toEqual([card]);
  });
  it("dữ liệu hỏng coi như trống", () => {
    expect(parseLibrary("xx").decks).toEqual([]);
    expect(parseBook('{"deadlines":5}').deadlines).toEqual([]);
  });
});

describe("xe và đồ dùng", () => {
  it("trạng thái hạn và ngày hết bảo hành", () => {
    const today = utcDate(2027, 1, 1);
    expect(status("2026-12-30", today)).toMatchObject({ tone: "red", daysLeft: -2 });
    expect(status("2027-01-20", today)!.tone).toBe("amber");
    expect(status("2027-06-01", today)!.tone).toBe("green");
    expect(status("", today)).toBeNull();
    expect(warrantyEnd({ bought: "2027-01-31", months: 1 })).toBe("2027-02-28");
  });
});
