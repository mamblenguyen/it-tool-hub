"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { formatVnd } from "@/core/billing-model";
import { BANKS, qrImageUrl } from "@/modules/qr-pay/banks";

const AMOUNTS = [20_000, 50_000, 100_000, 200_000];
export const DONATE_NOTE = "Ung ho IT Tool Hub";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => setCopied(false),
    );
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="break-words font-semibold">{value}</dd>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => void copy()} aria-label={`Sao chép ${label.toLowerCase()}`}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Đã chép" : "Chép"}
      </Button>
    </div>
  );
}

/** Mã VietQR và số tài khoản nhận ủng hộ. Số tiền là tùy người gửi; để trống thì tự nhập trong app ngân hàng. */
export function DonateCard({ bank, account, name }: { bank: string; account: string; name: string }) {
  const [amount, setAmount] = useState(0);
  const qr = qrImageUrl(bank, account, { amount, note: DONATE_NOTE, name });
  const bankName = BANKS.find(([code]) => code === bank.toUpperCase())?.[1] ?? bank;

  return (
    <div className="grid gap-6 rounded-2xl border bg-card p-5 shadow-sm sm:grid-cols-[auto_1fr] sm:items-start">
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh QR từ dịch vụ VietQR
        <img src={qr} alt={`Mã QR chuyển khoản tới ${bankName} ${account}`} width={240} className="mx-auto rounded-xl border bg-white" />
      )}
      <div className="min-w-0 space-y-4">
        <dl className="divide-y">
          <CopyRow label="Ngân hàng" value={bankName} />
          <CopyRow label="Số tài khoản" value={account} />
          {name && <CopyRow label="Chủ tài khoản" value={name} />}
          <CopyRow label="Nội dung chuyển khoản" value={DONATE_NOTE} />
        </dl>
        <div>
          <p className="mb-2 text-sm font-medium">Số tiền (không bắt buộc)</p>
          <div className="flex flex-wrap gap-2">
            {AMOUNTS.map((a) => (
              <Button key={a} type="button" size="sm" variant={amount === a ? "default" : "outline"} aria-pressed={amount === a} onClick={() => setAmount(amount === a ? 0 : a)}>
                {formatVnd(a)}
              </Button>
            ))}
          </div>
          <Label htmlFor="amount" className="mt-3 block">Số khác (₫)</Label>
          <Input id="amount" inputMode="numeric" value={amount ? amount.toLocaleString("vi-VN") : ""} onChange={(e) => setAmount(Math.min(Number(e.target.value.replace(/\D/g, "")) || 0, 999_999_999))} />
        </div>
      </div>
    </div>
  );
}
