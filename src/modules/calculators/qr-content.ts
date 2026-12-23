/** Đọc hiểu nội dung trong mã QR: liên kết, chuyển khoản VietQR, Wi-Fi, số điện thoại, chữ. Thuần. */

export type QrContent =
  | { kind: "url"; url: string; host: string }
  | { kind: "bank"; bank: string; account: string; amount: number; note: string; name: string }
  | { kind: "wifi"; ssid: string; password: string }
  | { kind: "phone"; phone: string }
  | { kind: "text" };

/** Mã BIN NAPAS của các ngân hàng hay gặp. */
const BINS: Record<string, string> = {
  "970436": "Vietcombank", "970407": "Techcombank", "970422": "MB Bank", "970418": "BIDV", "970415": "VietinBank",
  "970405": "Agribank", "970416": "ACB", "970432": "VPBank", "970423": "TPBank", "970403": "Sacombank",
  "970437": "HDBank", "970441": "VIB", "970443": "SHB", "970426": "MSB", "970448": "OCB", "970440": "SeABank",
};

/** Chuỗi EMVCo: mỗi mục gồm 2 số mã, 2 số độ dài, rồi nội dung. Sai độ dài thì trả null. */
function tlv(text: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < text.length) {
    const head = /^(\d{2})(\d{2})/.exec(text.slice(i, i + 4));
    if (!head) return null;
    const value = text.slice(i + 4, i + 4 + Number(head[2]));
    if (value.length !== Number(head[2])) return null;
    out.set(head[1], value);
    i += 4 + value.length;
  }
  return out;
}

function vietQr(text: string): QrContent | null {
  const top = text.startsWith("000201") ? tlv(text) : null;
  const merchant = tlv(top?.get("38") ?? "");
  if (!top || merchant?.get("00") !== "A000000727") return null;
  const receiver = tlv(merchant.get("01") ?? "");
  const bin = receiver?.get("00");
  const account = receiver?.get("01");
  if (!bin || !account) return null;
  return { kind: "bank", bank: BINS[bin] ?? `Ngân hàng mã ${bin}`, account, amount: Number(top.get("54")) || 0, note: tlv(top.get("62") ?? "")?.get("08") ?? "", name: top.get("59") ?? "" };
}

/** `WIFI:T:WPA;S:ten;P:matkhau;;` — dấu \ đứng trước ký tự đặc biệt. */
function wifi(text: string): QrContent | null {
  if (!/^WIFI:/i.test(text)) return null;
  const fields = new Map<string, string>();
  for (const m of text.slice(5).matchAll(/([A-Z]):((?:\\.|[^;\\])*);/gi)) fields.set(m[1].toUpperCase(), m[2].replace(/\\(.)/g, "$1"));
  const ssid = fields.get("S");
  return ssid ? { kind: "wifi", ssid, password: fields.get("P") ?? "" } : null;
}

export function readQr(raw: string): QrContent {
  const text = raw.trim();
  // chỉ http/https mới thành liên kết bấm được (không bao giờ javascript:, data:…)
  if (/^https?:\/\//i.test(text) && !/\s/.test(text)) {
    try {
      const url = new URL(text);
      return { kind: "url", url: url.href, host: url.hostname };
    } catch {
      return { kind: "text" };
    }
  }
  const phone = /^tel:([+\d][\d\s.-]{2,20})$/i.exec(text)?.[1];
  if (phone) return { kind: "phone", phone: phone.replace(/[^+\d]/g, "") };
  return vietQr(text) ?? wifi(text) ?? { kind: "text" };
}
