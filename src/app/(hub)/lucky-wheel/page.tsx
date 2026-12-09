import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { LuckyWheel } from "@/modules/lucky-wheel/LuckyWheel";

export const metadata: Metadata = { title: "Vòng quay may mắn", robots: { index: false } };

export default async function LuckyWheelPage() {
  const { user } = await requireToolPage("lucky-wheel", "/lucky-wheel");
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Vòng quay may mắn</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhập danh sách, bấm Quay. Kết quả chọn ngẫu nhiên và công bằng cho mọi mục.</p>
      </div>
      <LuckyWheel userId={user.id} />
    </main>
  );
}
