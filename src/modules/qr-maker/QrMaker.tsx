"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { buildPayload, type QrForm, type QrKind } from "./payload";

const KINDS: { value: QrKind; label: string }[] = [
  { value: "url", label: "Liên kết web" },
  { value: "text", label: "Văn bản" },
  { value: "wifi", label: "Wifi" },
  { value: "phone", label: "Số điện thoại" },
  { value: "email", label: "Email" },
  { value: "vcard", label: "Danh bạ (vCard)" },
];

const INITIAL: QrForm = {
  kind: "url",
  url: "",
  text: "",
  wifi: { ssid: "", password: "", security: "WPA", hidden: false },
  phone: "",
  email: { to: "", subject: "", body: "" },
  vcard: { name: "", phone: "", email: "", org: "" },
};

const SIZES = [256, 512, 1024];
const LEVELS = [
  { value: "L", label: "Thấp (nhiều dữ liệu)" },
  { value: "M", label: "Vừa" },
  { value: "Q", label: "Khá" },
  { value: "H", label: "Cao (chịu được bẩn, rách)" },
] as const;

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

export function QrMaker({ userId }: { userId: string }) {
  const [form, setForm] = useLocalState(`qr-maker:${userId}`, INITIAL);
  const [size, setSize] = useState(512);
  const [level, setLevel] = useState<(typeof LEVELS)[number]["value"]>("M");
  const [fg, setFg] = useState("#000000");
  const [bg, setBg] = useState("#ffffff");
  const [result, setResult] = useState<{ key: string; png: string | null; failed: string }>({ key: "", png: null, failed: "" });

  const built = buildPayload(form);
  const value = built.ok ? built.value : null;
  const key = value ? JSON.stringify([value, size, level, fg, bg]) : "";
  // chỉ dùng kết quả nếu đúng với các tùy chọn hiện tại (kết quả cũ về muộn bị bỏ qua)
  const png = result.key === key ? result.png : null;
  const failed = result.key === key ? result.failed : "";

  useEffect(() => {
    if (!value) return;
    let alive = true;
    QRCode.toDataURL(value, { width: size, margin: 2, errorCorrectionLevel: level, color: { dark: fg, light: bg } })
      .then((url) => alive && setResult({ key, png: url, failed: "" }))
      .catch(() => alive && setResult({ key, png: null, failed: "Nội dung quá dài để tạo mã QR. Hãy rút ngắn hoặc giảm mức chống lỗi." }));
    return () => {
      alive = false;
    };
  }, [value, size, level, fg, bg, key]);

  const set = <K extends keyof QrForm>(key: K, v: QrForm[K]) => setForm({ ...form, [key]: v });
  const contrastWarn = fg.toLowerCase() === bg.toLowerCase();

  async function saveSvg() {
    if (!value) return;
    const svg = await QRCode.toString(value, { type: "svg", margin: 2, errorCorrectionLevel: level, color: { dark: fg, light: bg } });
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    download(url, "ma-qr.svg");
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_340px]">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
        <div>
          <Label htmlFor="qr-kind">Loại mã</Label>
          <Select id="qr-kind" value={form.kind} onChange={(e) => set("kind", e.target.value as QrKind)}>
            {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </Select>
        </div>

        {form.kind === "url" && (
          <div><Label htmlFor="qr-url">Địa chỉ web</Label><Input id="qr-url" value={form.url} onChange={(e) => set("url", e.target.value)} placeholder="example.com" inputMode="url" autoComplete="off" /></div>
        )}
        {form.kind === "text" && (
          <div><Label htmlFor="qr-text">Nội dung</Label><Textarea id="qr-text" rows={5} value={form.text} onChange={(e) => set("text", e.target.value)} maxLength={1000} /></div>
        )}
        {form.kind === "wifi" && (
          <div className="space-y-3">
            <div><Label htmlFor="qr-ssid">Tên mạng wifi (SSID)</Label><Input id="qr-ssid" value={form.wifi.ssid} onChange={(e) => set("wifi", { ...form.wifi, ssid: e.target.value })} autoComplete="off" /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="qr-sec">Bảo mật</Label>
                <Select id="qr-sec" value={form.wifi.security} onChange={(e) => set("wifi", { ...form.wifi, security: e.target.value as QrForm["wifi"]["security"] })}>
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Không mật khẩu</option>
                </Select>
              </div>
              {form.wifi.security !== "nopass" && (
                <div><Label htmlFor="qr-pass">Mật khẩu</Label><Input id="qr-pass" value={form.wifi.password} onChange={(e) => set("wifi", { ...form.wifi, password: e.target.value })} autoComplete="off" /></div>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.wifi.hidden} onChange={(e) => set("wifi", { ...form.wifi, hidden: e.target.checked })} /> Mạng ẩn (không hiện tên)</label>
            <p className="text-xs text-muted-foreground">Khách quét mã bằng camera điện thoại là vào wifi, không phải gõ mật khẩu. Mật khẩu chỉ nằm trong mã, không gửi đi đâu.</p>
          </div>
        )}
        {form.kind === "phone" && (
          <div><Label htmlFor="qr-phone">Số điện thoại</Label><Input id="qr-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" placeholder="0912 345 678" /></div>
        )}
        {form.kind === "email" && (
          <div className="space-y-3">
            <div><Label htmlFor="qr-to">Gửi tới</Label><Input id="qr-to" value={form.email.to} onChange={(e) => set("email", { ...form.email, to: e.target.value })} inputMode="email" /></div>
            <div><Label htmlFor="qr-sub">Tiêu đề (không bắt buộc)</Label><Input id="qr-sub" value={form.email.subject} onChange={(e) => set("email", { ...form.email, subject: e.target.value })} /></div>
            <div><Label htmlFor="qr-body">Nội dung (không bắt buộc)</Label><Textarea id="qr-body" rows={3} value={form.email.body} onChange={(e) => set("email", { ...form.email, body: e.target.value })} /></div>
          </div>
        )}
        {form.kind === "vcard" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="qr-vn">Họ tên</Label><Input id="qr-vn" value={form.vcard.name} onChange={(e) => set("vcard", { ...form.vcard, name: e.target.value })} /></div>
            <div><Label htmlFor="qr-vo">Công ty</Label><Input id="qr-vo" value={form.vcard.org} onChange={(e) => set("vcard", { ...form.vcard, org: e.target.value })} /></div>
            <div><Label htmlFor="qr-vp">Điện thoại</Label><Input id="qr-vp" value={form.vcard.phone} onChange={(e) => set("vcard", { ...form.vcard, phone: e.target.value })} inputMode="tel" /></div>
            <div><Label htmlFor="qr-ve">Email</Label><Input id="qr-ve" value={form.vcard.email} onChange={(e) => set("vcard", { ...form.vcard, email: e.target.value })} inputMode="email" /></div>
          </div>
        )}

        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Tùy chỉnh màu, kích thước</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="qr-size">Kích thước ảnh</Label><Select id="qr-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>{SIZES.map((s) => <option key={s} value={s}>{s} × {s} px</option>)}</Select></div>
            <div><Label htmlFor="qr-lvl">Khả năng chống lỗi</Label><Select id="qr-lvl" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>{LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</Select></div>
            <div><Label htmlFor="qr-fg">Màu mã</Label><input id="qr-fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-9 w-full cursor-pointer rounded border bg-transparent p-0.5" /></div>
            <div><Label htmlFor="qr-bg">Màu nền</Label><input id="qr-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-9 w-full cursor-pointer rounded border bg-transparent p-0.5" /></div>
          </div>
          {contrastWarn && <p role="alert" className="mt-2 text-xs text-destructive">Màu mã trùng màu nền nên không quét được.</p>}
          <p className="mt-2 text-xs text-muted-foreground">Nên giữ mã tối trên nền sáng để điện thoại quét dễ.</p>
        </details>
      </section>

      <section className="rounded-xl border bg-card p-5 text-center shadow-xs">
        {png ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh data URL do trình duyệt tự tạo */}
            <img src={png} alt="Mã QR vừa tạo" width={280} height={280} className="mx-auto rounded-lg border" />
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={() => download(png, "ma-qr.png")}><Download className="size-4" /> Tải PNG</Button>
              <Button type="button" variant="outline" onClick={saveSvg}><Download className="size-4" /> Tải SVG</Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">SVG phóng to không vỡ, dùng để in biển lớn.</p>
          </>
        ) : (
          <p role="status" className="flex h-64 items-center justify-center px-4 text-sm text-muted-foreground">
            {failed || (built.ok ? "Đang tạo mã…" : built.error)}
          </p>
        )}
      </section>
    </div>
  );
}
