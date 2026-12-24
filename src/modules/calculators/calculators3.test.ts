import { describe, expect, it } from "vitest";
import { evaluate, formatResult, toInput } from "./scientific";
import { moneyToWords, numberToWords, readNumber } from "./words";
import { flatPayment, installment } from "./installment";
import { compareUnitPrices, paint, tiles, tripCost } from "./household";
import { cycles, energy, parseClock, pregnancy, sleepTimes } from "./wellness";
import { canChiDay, describeDay, lunarToSolar } from "./lunar-convert";
import { formatDuration, pomodoroPhase } from "./timer";
import { toIso, utcDate } from "./dates";
import { CALCULATORS, CALCULATOR_GROUPS, calculator } from "./catalog";

describe("máy tính", () => {
  it("đúng thứ tự phép tính, ngoặc, lũy thừa, dấu âm", () => {
    expect(evaluate("2+3×4")).toBe(14);
    expect(evaluate("(2+3)*4")).toBe(20);
    expect(evaluate("2^3^2")).toBe(512);
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("10÷4−1")).toBe(1.5);
    expect(evaluate("2(3+1")).toBe(8);
    expect(evaluate("5!")).toBe(120);
  });
  it("phần trăm, hàm số, dấu phẩy thập phân", () => {
    expect(evaluate("200+10%")).toBe(220);
    expect(evaluate("200-10%")).toBe(180);
    expect(evaluate("200×10%")).toBe(20);
    expect(evaluate("50%")).toBe(0.5);
    expect(evaluate("1,5+1,5")).toBe(3);
    expect(evaluate("√(16)+log(1000)")).toBe(7);
    expect(evaluate("sin(30)")).toBeCloseTo(0.5, 10);
    expect(evaluate("cos(pi)", "rad")).toBeCloseTo(-1, 10);
    expect(formatResult(evaluate("0,1+0,2")!)).toBe("0,3");
    expect(evaluate(toInput(1234.5))).toBe(1234.5);
    expect(evaluate(toInput(2e25))).toBeCloseTo(2e25, -15);
  });
  it("sai cú pháp hoặc không xác định là null", () => {
    for (const bad of ["", "2+", "1/0", "√(-1)", "tan(90)", "abc", "2)", "1..2", "alert(1)", "200!"]) expect(evaluate(bad), bad).toBeNull();
  });
});

describe("đọc số thành chữ", () => {
  it("các quy tắc mốt, tư, lăm, linh, mười", () => {
    expect(numberToWords("0")).toBe("không");
    expect(numberToWords("15")).toBe("mười lăm");
    expect(numberToWords("21")).toBe("hai mươi mốt");
    expect(numberToWords("24")).toBe("hai mươi tư");
    expect(numberToWords("105")).toBe("một trăm linh năm");
    expect(numberToWords("1.005")).toBe("một nghìn không trăm linh năm");
    expect(numberToWords("1.000.050")).toBe("một triệu không trăm năm mươi");
    expect(numberToWords("2.000.000.000")).toBe("hai tỷ");
    expect(numberToWords("1.000.000.000.001")).toBe("một nghìn tỷ không trăm linh một");
    expect(moneyToWords("12.500.000")).toBe("Mười hai triệu năm trăm nghìn đồng");
  });
  it("từ chối chữ, dấu chấm đặt sai và số quá dài", () => {
    for (const bad of ["", "abc", "3.5", "12.50", "1,", ",5", "1,2,3", "1".repeat(19), "1,1234567"]) expect(numberToWords(bad)).toBeNull();
  });
  it("số lẻ", () => {
    expect(numberToWords("3,5")).toBe("ba phẩy năm");
    expect(numberToWords("3,50")).toBe("ba phẩy năm");
    expect(numberToWords("3,05")).toBe("ba phẩy không năm");
    expect(numberToWords("0,25")).toBe("không phẩy hai mươi lăm");
    expect(numberToWords("3,14159")).toBe("ba phẩy một bốn một năm chín");
    expect(numberToWords("-0,5")).toBe("âm không phẩy năm");
    expect(numberToWords("-0")).toBe("không");
  });
  it("đơn vị và chữ chẵn", () => {
    expect(readNumber("12.500.000", { unit: "vnd", even: true })).toBe("Mười hai triệu năm trăm nghìn đồng chẵn");
    expect(readNumber("12,5", { unit: "usd", even: true })).toBe("Mười hai đô la Mỹ và năm mươi xu");
    expect(readNumber("2", { unit: "eur", even: true })).toBe("Hai euro chẵn");
    expect(readNumber("75,5", { unit: "m2", even: true })).toBe("Bảy mươi lăm phẩy năm mét vuông");
    expect(readNumber("2", { unit: "kg" })).toBe("Hai ki-lô-gam");
  });
  it("tiếng Anh", () => {
    const en = (v: string, unit: "none" | "usd" | "vnd" | "m2" = "none", even = false) => readNumber(v, { unit, even, lang: "en" });
    expect(en("0")).toBe("zero");
    expect(en("115")).toBe("one hundred fifteen");
    expect(en("1.000.021")).toBe("one million twenty-one");
    expect(en("2.000.000.000.000.000")).toBe("two quadrillion");
    expect(en("12.500.000", "vnd", true)).toBe("Twelve million five hundred thousand Vietnamese dong only");
    expect(en("1", "usd", true)).toBe("One US dollar only");
    expect(en("1,01", "usd")).toBe("One US dollar and one cent");
    expect(en("-3,5", "m2")).toBe("Minus three point five square metres");
  });
});

describe("trả góp", () => {
  it("không trả dư thì lãi 0%", () => {
    expect(installment(12_000_000, 0, 0, 1_000_000, 12)!.yearlyNominal).toBe(0);
  });
  it("tìm lại đúng lãi của khoản trả đều 1%/tháng", () => {
    const pay = (10_000_000 * 0.01) / (1 - Math.pow(1.01, -12));
    expect(installment(10_000_000, 0, 0, pay, 12)!.monthlyRate).toBeCloseTo(1, 6);
  });
  it("lãi phẳng thật ra cao gần gấp đôi; phí thu ngay làm lãi tăng", () => {
    const pay = flatPayment(10_000_000, 1.5, 12);
    const r = installment(10_000_000, 0, 0, pay, 12)!;
    expect(r.monthlyRate).toBeGreaterThan(2.5);
    expect(r.extra).toBeCloseTo(1_800_000, 0);
    expect(installment(10_000_000, 0, 500_000, pay, 12)!.monthlyRate).toBeGreaterThan(r.monthlyRate);
  });
  it("số liệu vô lý là null", () => {
    expect(installment(1_000_000, 1_000_000, 0, 100_000, 12)).toBeNull();
    expect(installment(1_000_000, 0, 0, 100_000, 1.5)).toBeNull();
  });
});

describe("việc nhà", () => {
  it("tiền xăng chia theo người", () => {
    expect(tripCost(100, 8, 20_000, 40_000, 4)).toMatchObject({ liters: 8, fuel: 160_000, total: 200_000, perPerson: 50_000 });
    expect(tripCost(0, 8, 20_000)).toBeNull();
  });
  it("gạch làm tròn lên viên và hộp, không dư do sai số", () => {
    expect(tiles(6, 6, 60, 60, 0, 4)).toMatchObject({ count: 100, boxes: 25 });
    expect(tiles(5, 4, 60, 60, 7, 4)).toMatchObject({ count: 60, boxes: 15 });
  });
  it("sơn trừ diện tích cửa, thêm trần", () => {
    const base = { length: 5, width: 4, height: 3, openings: 4, coats: 2, coverage: 10, ceiling: false };
    expect(paint(base)).toEqual({ area: 50, liters: 10 });
    expect(paint({ ...base, ceiling: true })!.area).toBe(70);
    expect(paint({ ...base, openings: 100 })).toBeNull();
  });
  it("so giá theo đơn vị", () => {
    const r = compareUnitPrices([{ price: 10_000, quantity: 100 }, { price: 30_000, quantity: 400 }, { price: NaN, quantity: 1 }]);
    expect(r.count).toBe(2);
    expect(r.rows[1]!.cheapest).toBe(true);
    expect(r.rows[0]!.morePct).toBeCloseTo(33.33, 1);
    expect(r.rows[2]).toBeNull();
  });
});

describe("sức khỏe", () => {
  it("BMR, TDEE theo Mifflin-St Jeor, không gợi ý ăn quá ít", () => {
    expect(energy("male", 30, 70, 175, 1.2)).toMatchObject({ bmr: 1649, tdee: 1979, waterMin: 2.1, waterMax: 2.5 });
    expect(energy("female", 60, 40, 150, 1.2)!.lose).toBe(1200);
    expect(energy("male", 10, 70, 175, 1.2)).toBeNull();
  });
  it("dự sinh = ngày đầu kỳ cuối + 280, chỉnh theo chu kỳ", () => {
    const lmp = utcDate(2026, 1, 1);
    const today = utcDate(2026, 3, 12);
    expect(toIso(pregnancy(lmp, today)!.due)).toBe("2026-10-08");
    expect(pregnancy(lmp, today)).toMatchObject({ weeks: 10, days: 0, trimester: 1 });
    expect(toIso(pregnancy(lmp, today, 35)!.due)).toBe("2026-10-15");
    expect(pregnancy(utcDate(2026, 4, 1), today)).toBeNull();
  });
  it("chu kỳ bắt đầu từ kỳ đang diễn ra", () => {
    const rows = cycles(utcDate(2026, 1, 1), utcDate(2026, 3, 1), 28, 5)!;
    expect(toIso(rows[0].period)).toBe("2026-02-26");
    expect(toIso(rows[0].ovulation)).toBe("2026-03-12");
    expect(toIso(rows[1].period)).toBe("2026-03-26");
    expect(cycles(utcDate(2026, 1, 1), utcDate(2026, 3, 1), 10, 5)).toBeNull();
  });
  it("giờ ngủ vòng qua nửa đêm", () => {
    expect(sleepTimes("wake", parseClock("06:30")!)[0]).toEqual({ cycles: 6, hours: 9, time: "21:15" });
    expect(sleepTimes("sleep", parseClock("23:00")!)[1].time).toBe("06:45");
    expect(parseClock("25:00")).toBeNull();
  });
});

describe("âm dương lịch", () => {
  it("đổi hai chiều khớp nhau", () => {
    expect(toIso(lunarToSolar(1, 1, 2026)!)).toBe("2026-02-17");
    expect(describeDay(utcDate(2026, 2, 17))).toMatchObject({ lunar: { day: 1, month: 1, year: 2026, leap: false }, year: "Bính Ngọ" });
    for (let i = 0; i < 400; i += 13) {
      const d = utcDate(2025, 1, 1 + i);
      const l = describeDay(d).lunar;
      expect(toIso(lunarToSolar(l.day, l.month, l.year, l.leap)!)).toBe(toIso(d));
    }
  });
  it("can chi ngày và ngày không tồn tại", () => {
    expect(canChiDay(utcDate(2000, 1, 1))).toBe("Mậu Ngọ");
    expect(lunarToSolar(1, 3, 2026, true)).toBeNull();
    expect(lunarToSolar(31, 1, 2026)).toBeNull();
  });
});

describe("hẹn giờ", () => {
  it("định dạng", () => {
    expect(formatDuration(65_000)).toBe("01:05");
    expect(formatDuration(1)).toBe("00:01");
    expect(formatDuration(3_600_000)).toBe("1:00:00");
    expect(formatDuration(1_250, true)).toBe("00:01,2");
  });
  it("các chặng Pomodoro", () => {
    expect(pomodoroPhase(0)).toMatchObject({ label: "Tập trung làm việc", round: 1, index: 0 });
    expect(pomodoroPhase(25 * 60_000)).toMatchObject({ label: "Nghỉ ngắn", left: 5 * 60_000 });
    expect(pomodoroPhase(115 * 60_000)).toMatchObject({ label: "Nghỉ dài", round: 4 });
    expect(pomodoroPhase(130 * 60_000)).toMatchObject({ round: 5, index: 8 });
  });
});

describe("danh mục", () => {
  it("không trùng đường dẫn, mọi tiện ích thuộc một nhóm", () => {
    expect(new Set(CALCULATORS.map((c) => c.href)).size).toBe(CALCULATORS.length);
    for (const c of CALCULATORS) expect(CALCULATOR_GROUPS).toContain(c.group);
    expect(calculator("/tinh/may-tinh").title).toBe("Máy tính khoa học");
  });
});
