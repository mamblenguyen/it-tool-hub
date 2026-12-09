import { describe, expect, it } from "vitest";
import { buildPayload, normalizeUrl, wifiEscape, wifiPayload, type QrForm } from "./payload";

const base: QrForm = { kind: "url", url: "", text: "", wifi: { ssid: "", password: "", security: "WPA", hidden: false }, phone: "", email: { to: "", subject: "", body: "" }, vcard: { name: "", phone: "", email: "", org: "" } };

describe("nội dung mã QR", () => {
  it("wifi đúng chuẩn WIFI:T:…;S:…;P:…;;", () => {
    expect(wifiPayload({ ssid: "Nha Hang", password: "matkhau123", security: "WPA", hidden: false })).toBe("WIFI:T:WPA;S:Nha Hang;P:matkhau123;;");
    expect(wifiPayload({ ssid: "Quan", password: "", security: "nopass", hidden: true })).toBe("WIFI:T:nopass;S:Quan;H:true;;");
  });
  it("thêm dấu \\ trước ký tự đặc biệt của wifi", () => {
    expect(wifiEscape('a;b,c:d"e\\f')).toBe('a\\;b\\,c\\:d\\"e\\\\f');
    expect(wifiPayload({ ssid: "A;B", password: "p:w;d1234", security: "WPA", hidden: false })).toBe("WIFI:T:WPA;S:A\\;B;P:p\\:w\\;d1234;;");
  });
  it("tự thêm https:// và loại bỏ thứ không phải địa chỉ web", () => {
    expect(normalizeUrl("example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(normalizeUrl("http://localhost")).toBeNull();
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("hai từ")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
  });
  it("kiểm tra từng loại và báo lỗi bằng tiếng Việt", () => {
    expect(buildPayload({ ...base, kind: "url", url: "toolhub.vn" })).toEqual({ ok: true, value: "https://toolhub.vn/" });
    expect(buildPayload({ ...base, kind: "text", text: "  " })).toMatchObject({ ok: false });
    expect(buildPayload({ ...base, kind: "wifi", wifi: { ssid: "A", password: "123", security: "WPA", hidden: false } })).toMatchObject({ ok: false });
    expect(buildPayload({ ...base, kind: "phone", phone: "0912 345 678" })).toEqual({ ok: true, value: "tel:0912345678" });
    expect(buildPayload({ ...base, kind: "phone", phone: "12" })).toMatchObject({ ok: false });
    expect(buildPayload({ ...base, kind: "email", email: { to: "a@b.vn", subject: "Chào bạn", body: "" } })).toEqual({ ok: true, value: "mailto:a@b.vn?subject=Ch%C3%A0o%20b%E1%BA%A1n" });
    expect(buildPayload({ ...base, kind: "email", email: { to: "sai", subject: "", body: "" } })).toMatchObject({ ok: false });
    const v = buildPayload({ ...base, kind: "vcard", vcard: { name: "Nguyễn Văn A", phone: "0912 345 678", email: "", org: "" } });
    expect(v).toMatchObject({ ok: true });
    if (v.ok) expect(v.value).toBe("BEGIN:VCARD\nVERSION:3.0\nFN:Nguyễn Văn A\nTEL:0912345678\nEND:VCARD");
  });
});
