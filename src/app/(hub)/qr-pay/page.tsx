import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { QrPay } from "@/modules/qr-pay/QrPay";

export const metadata: Metadata = { title: "Mã QR nhận tiền", robots: { index: false } };

export default async function QrPayPage() {
  const { user } = await requireToolPage("qr-pay", "/qr-pay");
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Mã QR nhận tiền</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tạo mã VietQR có sẵn số tiền và nội dung để khách quét.</p>
      </div>
      <QrPay userId={user.id} />
    </main>
  );
}
