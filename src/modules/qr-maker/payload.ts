/** Chuỗi nội dung đưa vào mã QR cho từng loại: liên kết, văn bản, wifi, điện thoại, email, danh bạ. Thuần. */
export type QrKind = "url" | "text" | "wifi" | "phone" | "email" | "vcard";

/** Ký tự đặc biệt của chuẩn WIFI: \ ; , : " phải thêm dấu \ phía trước. */
export const wifiEscape = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");

export type WifiInput = { ssid: string; password: string; security: "WPA" | "WEP" | "nopass"; hidden: boolean };

export function wifiPayload({ ssid, password, security, hidden }: WifiInput): string {
  const t = security === "nopass" ? "nopass" : security;
  const pass = security === "nopass" ? "" : `P:${wifiEscape(password)};`;
  return `WIFI:T:${t};S:${wifiEscape(ssid)};${pass}${hidden ? "H:true;" : ""};`;
}

/** Thêm https:// nếu người dùng gõ "example.com". Trả null khi không giống địa chỉ web. */
export function normalizeUrl(input: string): string | null {
  const v = input.trim();
  if (!v || /\s/.test(v)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const vcardEscape = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");

export function vcardPayload(p: { name: string; phone: string; email: string; org: string }): string {
  return ["BEGIN:VCARD", "VERSION:3.0", `FN:${vcardEscape(p.name)}`, p.org ? `ORG:${vcardEscape(p.org)}` : "", p.phone ? `TEL:${p.phone.replace(/[^\d+]/g, "")}` : "", p.email ? `EMAIL:${vcardEscape(p.email)}` : "", "END:VCARD"].filter(Boolean).join("\n");
}

export type QrForm = {
  kind: QrKind;
  url: string;
  text: string;
  wifi: WifiInput;
  phone: string;
  email: { to: string; subject: string; body: string };
  vcard: { name: string; phone: string; email: string; org: string };
};

/** Nội dung QR từ biểu mẫu, hoặc lời báo lỗi để hiện cho người dùng. */
export function buildPayload(f: QrForm): { ok: true; value: string } | { ok: false; error: string } {
  switch (f.kind) {
    case "url": {
      const u = normalizeUrl(f.url);
      return u ? { ok: true, value: u } : { ok: false, error: "Nhập địa chỉ web hợp lệ, ví dụ example.com" };
    }
    case "text":
      return f.text.trim() ? { ok: true, value: f.text } : { ok: false, error: "Nhập nội dung cần tạo mã" };
    case "wifi":
      if (!f.wifi.ssid.trim()) return { ok: false, error: "Nhập tên mạng wifi" };
      if (f.wifi.security !== "nopass" && f.wifi.password.length < (f.wifi.security === "WPA" ? 8 : 5)) return { ok: false, error: f.wifi.security === "WPA" ? "Mật khẩu WPA dài ít nhất 8 ký tự" : "Mật khẩu WEP dài ít nhất 5 ký tự" };
      return { ok: true, value: wifiPayload(f.wifi) };
    case "phone": {
      const n = f.phone.replace(/[^\d+]/g, "");
      return /^\+?\d{8,15}$/.test(n) ? { ok: true, value: `tel:${n}` } : { ok: false, error: "Số điện thoại không hợp lệ" };
    }
    case "email": {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.to.trim())) return { ok: false, error: "Email không hợp lệ" };
      const q = [f.email.subject && `subject=${encodeURIComponent(f.email.subject)}`, f.email.body && `body=${encodeURIComponent(f.email.body)}`].filter(Boolean).join("&");
      return { ok: true, value: `mailto:${f.email.to.trim()}${q ? `?${q}` : ""}` };
    }
    case "vcard":
      return f.vcard.name.trim() ? { ok: true, value: vcardPayload(f.vcard) } : { ok: false, error: "Nhập họ tên" };
  }
}
