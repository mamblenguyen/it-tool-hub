import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { SplitBill } from "@/modules/split-bill/SplitBill";

export const metadata: Metadata = { title: "Chia tiền nhóm", robots: { index: false } };

export default async function SplitBillPage() {
  const { user } = await requireToolPage("split-bill", "/split-bill");
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Chia tiền nhóm</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ghi ai trả gì, ứng dụng tính ai cần chuyển cho ai với ít lần chuyển nhất.</p>
      </div>
      <SplitBill userId={user.id} />
    </main>
  );
}
