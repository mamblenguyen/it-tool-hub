import { describe, expect, it } from "vitest";
import { solarToLunar } from "./calendar/lunar";
import { lunarToSolar, nextEvent, plan, type Rule } from "./reminders/schedule";
import { electricityBill, grossToNet, incomeTax, loan } from "./calculators/rules";
import { balances, settle } from "./split-bill/settle";
import { jpegsToPdf } from "./scan-pdf/pdf";
import { canChiDay, goodHours } from "./today/format";
import { qrImageUrl } from "./qr-pay/banks";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const rule = (over: Partial<Rule>): Rule => ({ calendar: "SOLAR", repeat: "YEARLY", day: 1, month: 1, year: 2026, daysBefore: 0, hour: 8, ...over });

describe("lịch nhắc", () => {
  it("đổi âm lịch sang dương lịch khớp với phép đổi ngược", () => {
    expect(iso(lunarToSolar(1, 1, 2027))).toBe("2027-02-06"); // mùng 1 Tết Đinh Mùi
    for (const [d, m] of [[10, 3], [15, 8], [23, 12], [30, 4]] as const) {
      const solar = lunarToSolar(d, m, 2027)!;
      const back = solarToLunar(solar.getUTCDate(), solar.getUTCMonth() + 1, solar.getUTCFullYear());
      expect(back.month).toBe(m);
      expect([d, 29]).toContain(back.day);
    }
  });

  it("lặp hằng năm, hằng tháng và một lần", () => {
    expect(iso(nextEvent(rule({ day: 29, month: 2 }), day("2027-01-01")))).toBe("2027-02-28");
    expect(iso(nextEvent(rule({ repeat: "MONTHLY", day: 31 }), day("2027-04-01")))).toBe("2027-04-30");
    expect(iso(nextEvent(rule({ repeat: "NONE", day: 5, month: 3, year: 2026 }), day("2026-12-07")))).toBeNull();
    const ram = nextEvent(rule({ calendar: "LUNAR", repeat: "MONTHLY", day: 15 }), day("2026-12-07"))!;
    expect(solarToLunar(ram.getUTCDate(), ram.getUTCMonth() + 1, ram.getUTCFullYear()).day).toBe(15);
  });

  it("giờ gửi theo giờ Việt Nam; đã quá giờ hôm nay thì chuyển lần sau", () => {
    const before = new Date("2026-12-06T23:00:00Z"); // 06:00 ngày 07/12 ở Việt Nam
    expect(plan(rule({ day: 7, month: 12 }), before)).toEqual({ eventDate: day("2026-12-07"), notifyAt: new Date("2026-12-07T01:00:00Z") });
    const after = new Date("2026-12-07T05:00:00Z"); // 12:00 ở Việt Nam
    expect(iso(plan(rule({ day: 7, month: 12 }), after).eventDate)).toBe("2027-12-07");
    // nhắc trước 3 ngày nhưng sự kiện còn 1 ngày: gửi ngay
    expect(plan(rule({ day: 8, month: 12, daysBefore: 3 }), after).notifyAt).toEqual(after);
  });
});

describe("máy tính", () => {
  it("thuế lũy tiến 5 bậc", () => {
    expect(incomeTax(0)).toBe(0);
    expect(incomeTax(10_000_000)).toBe(500_000);
    expect(incomeTax(30_000_000)).toBe(2_500_000);
    expect(incomeTax(120_000_000)).toBe(500_000 + 2_000_000 + 6_000_000 + 12_000_000 + 7_000_000);
  });

  it("lương 30 triệu, 1 người phụ thuộc", () => {
    const r = grossToNet(30_000_000, 1, 1);
    expect(r.insurance).toBe(3_150_000);
    expect(r.taxable).toBe(30_000_000 - 3_150_000 - 15_500_000 - 6_200_000);
    expect(r.tax).toBe(257_500);
    expect(r.net).toBe(26_592_500);
    // lương cao: BHXH, BHYT chạm trần, BHTN theo trần vùng
    expect(grossToNet(200_000_000, 0, 1)).toMatchObject({ social: 4_048_000, health: 759_000, unemployment: 1_062_000 });
  });

  it("tiền điện theo bậc và lịch trả nợ", () => {
    expect(electricityBill(250, 0.08)).toMatchObject({ before: 100 * 1901 + 100 * 2289 + 50 * 2894 });
    expect(electricityBill(0).total).toBe(0);
    const flat = loan(120_000_000, 12, 12, "declining");
    expect(flat.rows[0]).toMatchObject({ principal: 10_000_000, interest: 1_200_000 });
    expect(flat.rows[11].balance).toBe(0);
    expect(loan(120_000_000, 0, 12, "annuity").interest).toBe(0);
  });
});

describe("chia tiền, PDF, QR, hôm nay", () => {
  it("tổng số dư bằng 0 và chuyển đúng số tiền", () => {
    const b = balances(["A", "B", "C"], [{ id: "1", label: "", amount: 100_000, payer: "A", among: ["A", "B", "C"] }]);
    expect(Object.values(b).reduce((s, v) => s + v, 0)).toBe(0);
    expect(settle(b).reduce((s, t) => s + t.amount, 0)).toBe(b.A);
    expect(settle({ A: 0, B: 0 })).toEqual([]);
  });

  it("PDF có bảng xref trỏ đúng đối tượng", () => {
    const text = new TextDecoder("latin1").decode(jpegsToPdf([{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 100, height: 200 }]));
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((at, i) => expect(text.slice(at, at + 8)).toContain(`${i + 1} 0 obj`));
  });

  it("QR chỉ nhận mã ngân hàng / số tài khoản hợp lệ; can chi và giờ hoàng đạo", () => {
    expect(qrImageUrl("VCB", "0123 456", { amount: 5000 })).toBe("https://img.vietqr.io/image/VCB-0123456-compact2.png?amount=5000");
    expect(qrImageUrl("../x", "0123456")).toBeNull();
    expect(canChiDay(day("2000-01-07"))).toBe("Giáp Tý");
    expect(goodHours(day("2000-01-07"))[0]).toContain("Tý");
    expect(goodHours(day("2000-01-07"))).toHaveLength(6);
  });
});
