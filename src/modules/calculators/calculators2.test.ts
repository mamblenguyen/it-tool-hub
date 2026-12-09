import { describe, expect, it } from "vitest";
import { compound, discounted, doublingYears, monthlyForGoal, percentChange, percentOf, vat, whatPercent } from "./finance";
import { bmi, classify, ftInToCm, lbToKg } from "./health";
import { addDays, ageInfo, daysBetween, difference, nextSolarBirthday, parseDate, todayVN, toIso, utcDate, ymd } from "./dates";
import { UNIT_GROUPS, convert, formatNumber } from "./units";
import { fromLetter, fromTen, gpa, neededNext, rank } from "./gpa";
import { cleanRates, convertCurrency, currencyList, formatMoney } from "./fx";
import { EMOJI_CATEGORIES, searchEmoji } from "./emoji-data";

describe("lãi kép", () => {
  it("gửi 100 triệu, 6%/năm nhập lãi theo năm, 10 năm → 179,08 triệu", () => {
    const r = compound({ principal: 100_000_000, monthly: 0, ratePct: 6, years: 10, perYear: 1 });
    expect(r.balance).toBeCloseTo(179_084_769.6, -2);
    expect(r.contributed).toBe(100_000_000);
    expect(r.rows).toHaveLength(10);
    expect(r.rows.at(-1)!.balance).toBeCloseTo(r.balance, 5);
  });
  it("nhập lãi theo tháng lớn hơn theo năm; lãi 0% thì chỉ có tiền góp", () => {
    const base = { principal: 1_000_000, monthly: 0, ratePct: 12, years: 5 } as const;
    expect(compound({ ...base, perYear: 12 }).balance).toBeGreaterThan(compound({ ...base, perYear: 1 }).balance);
    const zero = compound({ principal: 1_000_000, monthly: 500_000, ratePct: 0, years: 2, perYear: 12 });
    expect(zero.balance).toBeCloseTo(13_000_000, 2);
    expect(zero.interest).toBeCloseTo(0, 2);
  });
  it("tính ngược số tiền góp mỗi tháng để đạt mục tiêu", () => {
    const m = monthlyForGoal(500_000_000, 50_000_000, 6, 5, 12);
    const check = compound({ principal: 50_000_000, monthly: m, ratePct: 6, years: 5, perYear: 12 }).balance;
    expect(check).toBeCloseTo(500_000_000, -1);
    expect(monthlyForGoal(10, 100, 5, 1)).toBe(0);
    expect(monthlyForGoal(1200, 0, 0, 1)).toBeCloseTo(100, 6);
  });
  it("thời gian nhân đôi", () => {
    const d = doublingYears(6, 1)!;
    expect(d.rule72).toBe(12);
    expect(d.exact).toBeCloseTo(11.896, 2);
    expect(doublingYears(0)).toBeNull();
  });
});

describe("phần trăm", () => {
  it("các phép cơ bản", () => {
    expect(percentOf(15, 200)).toBe(30);
    expect(whatPercent(30, 200)).toBe(15);
    expect(whatPercent(1, 0)).toBeNull();
    expect(percentChange(80, 100)).toBe(25);
    expect(percentChange(100, 80)).toBe(-20);
    expect(percentChange(0, 5)).toBeNull();
  });
  it("giảm giá nối tiếp không cộng dồn, và VAT hai chiều", () => {
    const d = discounted(1_000_000, 30, 10);
    expect(d.final).toBeCloseTo(630_000, 6);
    expect(d.effectivePct).toBeCloseTo(37, 6);
    expect(vat(1_000_000, 10, "add")).toEqual({ net: 1_000_000, tax: 100_000, gross: 1_100_000 });
    const r = vat(1_100_000, 10, "remove");
    expect(r.net).toBeCloseTo(1_000_000, 6);
    expect(r.tax).toBeCloseTo(100_000, 6);
  });
});

describe("BMI", () => {
  it("70kg cao 170cm → 24,2 thừa cân theo ngưỡng châu Á", () => {
    const r = bmi(70, 170)!;
    expect(r.bmi).toBe(24.2);
    expect(r.cls.id).toBe("over");
    expect(r.healthyMin).toBe(53.5);
    expect(r.healthyMax).toBe(66.2);
    expect(r.toLose).toBe(3.8);
    expect(r.toGain).toBe(0);
  });
  it("ngưỡng phân loại và dữ liệu sai", () => {
    expect(classify(18.4).id).toBe("thin");
    expect(classify(18.5).id).toBe("normal");
    expect(classify(22.9).id).toBe("normal");
    expect(classify(23).id).toBe("over");
    expect(classify(25).id).toBe("obese1");
    expect(classify(30).id).toBe("obese2");
    expect(bmi(5, 170)).toBeNull();
    expect(bmi(70, 20)).toBeNull();
  });
  it("đổi đơn vị Anh", () => {
    expect(lbToKg(154.324)).toBeCloseTo(70, 2);
    expect(ftInToCm(5, 7)).toBeCloseTo(170.18, 2);
  });
});

describe("ngày tháng", () => {
  it("đọc ngày hợp lệ, từ chối ngày không tồn tại", () => {
    expect(toIso(parseDate("2026-12-09")!)).toBe("2026-12-09");
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("09/12/2026")).toBeNull();
  });
  it("tuổi theo lịch: mượn ngày của tháng trước", () => {
    expect(ymd(utcDate(1990, 5, 20), utcDate(2026, 12, 9))).toEqual({ years: 36, months: 6, days: 19 });
    expect(ymd(utcDate(2000, 1, 31), utcDate(2000, 3, 1))).toEqual({ years: 0, months: 1, days: 1 });
    expect(ymd(utcDate(2000, 12, 25), utcDate(2001, 1, 5))).toEqual({ years: 0, months: 0, days: 11 });
  });
  it("khoảng cách hai ngày, ngày làm việc, tự đổi chỗ khi ngược", () => {
    const d = difference(utcDate(2026, 12, 1), utcDate(2026, 12, 15));
    expect(d.totalDays).toBe(14);
    expect(d.weeks).toBe(2);
    expect(d.workingDays).toBe(10);
    const r = difference(utcDate(2026, 12, 15), utcDate(2026, 12, 1));
    expect(r.totalDays).toBe(14);
    expect(r.reversed).toBe(true);
    expect(daysBetween(utcDate(2026, 1, 1), utcDate(2027, 1, 1))).toBe(365);
    expect(toIso(addDays(utcDate(2026, 12, 31), 1))).toBe("2027-01-01");
  });
  it("sinh nhật tiếp theo, kể cả 29/2 và đúng hôm nay", () => {
    expect(toIso(nextSolarBirthday(utcDate(1990, 12, 9), utcDate(2026, 12, 9)))).toBe("2026-12-09");
    expect(toIso(nextSolarBirthday(utcDate(1990, 5, 20), utcDate(2026, 12, 9)))).toBe("2027-05-20");
    expect(toIso(nextSolarBirthday(utcDate(2000, 2, 29), utcDate(2027, 1, 10)))).toBe("2027-02-28");
  });
  it("tuổi âm lịch: ngày sinh dương 2000-01-01 là 25/11 năm Kỷ Mão 1999", () => {
    const info = ageInfo(utcDate(2000, 1, 1), utcDate(2026, 12, 9))!;
    expect(info.lunar.birth).toMatchObject({ day: 25, month: 11, year: 1999, canChi: "Kỷ Mão" });
    expect(info.age.years).toBe(26);
    expect(info.lunar.mu).toBe(28); // năm âm hiện tại 2026 − 1999 + 1
    expect(info.next.turning).toBe(27);
    expect(info.lunar.nextBirthday).not.toBeNull();
    expect(info.lunar.nextBirthday!.inDays).toBeGreaterThanOrEqual(0);
    expect(ageInfo(utcDate(2030, 1, 1), utcDate(2026, 12, 9))).toBeNull();
  });
  it("hôm nay theo giờ Việt Nam: 18h UTC đã sang ngày hôm sau", () => {
    expect(toIso(todayVN(new Date("2026-12-09T18:00:00Z")))).toBe("2026-12-10");
    expect(toIso(todayVN(new Date("2026-12-09T10:00:00Z")))).toBe("2026-12-09");
  });
});

describe("đổi đơn vị", () => {
  it("chiều dài, khối lượng, diện tích", () => {
    expect(convert("length", "km", "m", 1.5)).toBe(1500);
    expect(convert("length", "in", "cm", 1)).toBeCloseTo(2.54, 10);
    expect(convert("mass", "luong", "g", 1)).toBeCloseTo(37.5, 10);
    expect(convert("mass", "lb", "kg", 10)).toBeCloseTo(4.5359237, 7);
    expect(convert("area", "sao", "m2", 1)).toBe(360);
    expect(convert("area", "ha", "m2", 2)).toBe(20_000);
  });
  it("nhiệt độ", () => {
    expect(convert("temperature", "c", "f", 100)).toBe(212);
    expect(convert("temperature", "f", "c", 32)).toBe(0);
    expect(convert("temperature", "c", "k", 0)).toBeCloseTo(273.15, 10);
    expect(convert("temperature", "k", "f", 273.15)).toBeCloseTo(32, 10);
  });
  it("nhóm hoặc đơn vị lạ cho null; đi qua rồi quay lại không đổi", () => {
    expect(convert("length", "m", "zz", 1)).toBeNull();
    expect(convert("nope", "m", "cm", 1)).toBeNull();
    expect(convert("length", "m", "cm", NaN)).toBeNull();
    for (const g of UNIT_GROUPS) {
      for (const a of g.units) {
        for (const b of g.units) {
          const there = convert(g.id, a.id, b.id, 12.5)!;
          expect(convert(g.id, b.id, a.id, there)!, `${g.id} ${a.id}↔${b.id}`).toBeCloseTo(12.5, 6);
        }
      }
    }
  });
  it("định dạng số", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(1234.5)).toBe("1.234,5");
    expect(formatNumber(1e-9)).toContain("e-9");
    expect(formatNumber(NaN)).toBe("—");
  });
});

describe("GPA", () => {
  it("quy đổi hệ 10 sang chữ và hệ 4 đúng các mốc biên", () => {
    expect(fromTen(8.5)).toEqual({ letter: "A", point: 4 });
    expect(fromTen(8.49)).toEqual({ letter: "B+", point: 3.5 });
    expect(fromTen(7)).toEqual({ letter: "B", point: 3 });
    expect(fromTen(5.5)).toEqual({ letter: "C", point: 2 });
    expect(fromTen(3.9)).toEqual({ letter: "F", point: 0 });
    expect(fromTen(10.1)).toBeNull();
    expect(fromLetter("b+")).toEqual({ letter: "B+", point: 3.5 });
    expect(fromLetter("Z")).toBeNull();
  });
  it("trung bình có trọng số tín chỉ, bỏ môn trống", () => {
    const r = gpa([{ credits: 3, score: "9" }, { credits: 2, score: "7,5" }, { credits: 4, score: "6" }, { credits: 3, score: "" }, { credits: 0, score: "10" }], "ten")!;
    expect(r.credits).toBe(9);
    expect(r.counted).toBe(3);
    expect(r.gpa4).toBeCloseTo((4 * 3 + 3 * 2 + 2 * 4) / 9, 10);
    expect(r.avg10).toBeCloseTo((9 * 3 + 7.5 * 2 + 6 * 4) / 9, 10);
    expect(gpa([], "ten")).toBeNull();
    const l = gpa([{ credits: 3, score: "A" }, { credits: 3, score: "C" }], "letter")!;
    expect(l.gpa4).toBe(3);
    expect(l.avg10).toBeNull();
  });
  it("xếp loại và điểm cần đạt kỳ tới", () => {
    expect(rank(3.6)).toBe("Xuất sắc");
    expect(rank(3.2)).toBe("Giỏi");
    expect(rank(2.5)).toBe("Khá");
    expect(rank(2.0)).toBe("Trung bình");
    expect(rank(1.2)).toBe("Yếu");
    expect(rank(0.5)).toBe("Kém");
    expect(neededNext(3.0, 60, 20, 3.2)).toBeCloseTo(3.8, 10);
    expect(neededNext(3.0, 60, 20, 3.9)).toBeNull();
    expect(neededNext(3.5, 100, 10, 2)).toBe(0);
  });
});

describe("tỷ giá", () => {
  const rates = { USD: 1, VND: 26000, EUR: 0.92, JPY: 160 };
  it("đổi qua USD và định dạng tiền", () => {
    expect(convertCurrency(100, "USD", "VND", rates)).toBe(2_600_000);
    expect(convertCurrency(26_000, "VND", "USD", rates)).toBeCloseTo(1, 10);
    expect(convertCurrency(1, "EUR", "JPY", rates)).toBeCloseTo(173.913, 3);
    expect(convertCurrency(1, "USD", "XXX", rates)).toBeNull();
    expect(formatMoney(2_600_000, "VND")).toBe("2.600.000");
    expect(formatMoney(1234.567, "USD")).toBe("1.234,57");
    expect(formatMoney(0.0385, "USD")).toBe("0,0385");
  });
  it("làm sạch dữ liệu ngoài: bỏ mã lạ và giá trị xấu, đòi phải có USD và VND", () => {
    expect(cleanRates({ USD: 1, VND: 26000, eur: 1, EUR: -1, JPY: "x", GBP: 0.8 })).toEqual({ USD: 1, VND: 26000, GBP: 0.8 });
    expect(cleanRates({ USD: 1 })).toBeNull();
    expect(cleanRates({ USD: 2, VND: 1 })).toBeNull();
    expect(cleanRates(null)).toBeNull();
  });
  it("danh sách đồng tiền: phổ biến trước, có VND đầu tiên", () => {
    const list = currencyList({ ...rates, AFN: 70, ZZZ: 3 });
    expect(list[0].code).toBe("VND");
    expect(list.map((l) => l.code)).toEqual(["VND", "USD", "EUR", "JPY", "AFN", "ZZZ"]);
  });
});

describe("emoji", () => {
  it("không có emoji trùng và mọi mục đều có tên", () => {
    const all = EMOJI_CATEGORIES.flatMap((c) => c.items);
    expect(all.length).toBeGreaterThan(300);
    expect(new Set(all.map((e) => e.char)).size).toBe(all.length);
    for (const e of all) {
      expect(e.char.length, e.name).toBeGreaterThan(0);
      expect(e.name.length, e.char).toBeGreaterThan(0);
      expect(/\s/.test(e.char), e.name).toBe(false);
    }
  });
  it("tìm theo tên, theo từ khóa, không phân biệt dấu", () => {
    expect(searchEmoji("tim").some((e) => e.char === "❤️")).toBe(true);
    expect(searchEmoji("lì xì").map((e) => e.char)).toContain("🧧");
    expect(searchEmoji("li xi").map((e) => e.char)).toContain("🧧");
    expect(searchEmoji("cười")[0].name.toLowerCase()).toContain("cười");
    expect(searchEmoji("khong co emoji nao ten nhu vay")).toEqual([]);
    expect(searchEmoji("   ")).toEqual([]);
  });
});
