"use client";

import { Input, Label, Select } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { BANKS, qrImageUrl } from "./banks";

const INITIAL = { bank: "VCB", account: "", name: "", amount: "", note: "" };

export function QrPay({ userId }: { userId: string }) {
  const [v, setV] = useLocalState(`qr-pay:${userId}`, INITIAL);
  const set = (key: keyof typeof INITIAL) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [key]: e.target.value });
  const url = qrImageUrl(v.bank, v.account, { amount: Number(v.amount.replace(/\D/g, "")), note: v.note, name: v.name });

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
        <div>
          <Label htmlFor="bank">Ngân hàng</Label>
          <Select id="bank" value={v.bank} onChange={set("bank")}>
            {BANKS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </Select>
        </div>
        <div><Label htmlFor="account">Số tài khoản</Label><Input id="account" value={v.account} onChange={set("account")} inputMode="numeric" /></div>
        <div><Label htmlFor="name">Tên chủ tài khoản</Label><Input id="name" value={v.name} onChange={set("name")} /></div>
        <div><Label htmlFor="amount">Số tiền (để trống nếu khách tự nhập)</Label><Input id="amount" value={v.amount} onChange={set("amount")} inputMode="numeric" /></div>
        <div><Label htmlFor="note">Nội dung chuyển khoản</Label><Input id="note" value={v.note} onChange={set("note")} maxLength={50} /></div>
        <p className="text-xs text-muted-foreground">Thông tin chỉ lưu trên trình duyệt này. Ảnh QR được tạo bởi img.vietqr.io.</p>
      </section>
      <section className="rounded-xl border bg-card p-5 text-center shadow-xs">
        {url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR từ dịch vụ VietQR */}
            <img src={url} alt="Mã QR nhận tiền" className="mx-auto w-full rounded-lg border bg-white" />
            <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-primary underline">Mở ảnh để tải về / in</a>
            <p className="mt-2 text-xs text-muted-foreground">Quét thử bằng app ngân hàng và kiểm tra tên người nhận trước khi dùng.</p>
          </>
        ) : (
          <p className="py-16 text-sm text-muted-foreground">Nhập số tài khoản để tạo mã QR.</p>
        )}
      </section>
    </div>
  );
}
