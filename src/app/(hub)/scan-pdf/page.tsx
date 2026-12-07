import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { ScanPdf } from "@/modules/scan-pdf/ScanPdf";

export const metadata: Metadata = { title: "Chụp giấy tờ thành PDF", robots: { index: false } };

export default async function ScanPdfPage() {
  await requireToolPage("scan-pdf", "/scan-pdf");
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Chụp giấy tờ thành PDF</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chụp từng trang, sắp xếp, tải về một file PDF để nộp hồ sơ.</p>
      </div>
      <ScanPdf />
    </main>
  );
}
