import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { QrMaker } from "@/modules/qr-maker/QrMaker";

export const metadata: Metadata = { title: "Tạo mã QR", robots: { index: false } };

export default async function QrMakerPage() {
  const { user } = await requireToolPage("qr-maker", "/qr-maker");
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Tạo mã QR</h1>
        <p className="mt-1 text-sm text-muted-foreground">Mã QR cho liên kết, văn bản, wifi, số điện thoại, email và danh bạ. Tạo ngay trên trình duyệt, nội dung không gửi đi đâu.</p>
      </div>
      <QrMaker userId={user.id} />
    </main>
  );
}
