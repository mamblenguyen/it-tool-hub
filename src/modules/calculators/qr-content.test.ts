import { describe, expect, it } from "vitest";
import { readQr } from "./qr-content";

const f = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

describe("nội dung mã QR", () => {
  it("đọc mã chuyển khoản VietQR", () => {
    const receiver = f("00", "970436") + f("01", "0123456789");
    const code = f("00", "01") + f("01", "12") + f("38", f("00", "A000000727") + f("01", receiver) + f("02", "QRIBFTTA")) + f("53", "704") + f("54", "50000") + f("58", "VN") + f("62", f("08", "Tien com")) + f("63", "ABCD");
    expect(readQr(code)).toEqual({ kind: "bank", bank: "Vietcombank", account: "0123456789", amount: 50000, note: "Tien com", name: "" });
    expect(readQr("000201999")).toEqual({ kind: "text" });
  });

  it("Wi-Fi, liên kết, điện thoại", () => {
    expect(readQr("WIFI:T:WPA;S:Nha\\;Toi;P:mat\\\\khau;;")).toEqual({ kind: "wifi", ssid: "Nha;Toi", password: "mat\\khau" });
    expect(readQr("https://example.com/a?b=1")).toMatchObject({ kind: "url", host: "example.com" });
    expect(readQr("tel:+84 912.345.678")).toEqual({ kind: "phone", phone: "+84912345678" });
  });

  it("không biến mã lạ thành liên kết", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://a b", "xin chào"]) expect(readQr(bad).kind).toBe("text");
  });
});
