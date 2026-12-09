import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { ColorPicker } from "@/modules/color-picker/ColorPicker";

export const metadata: Metadata = { title: "Chọn màu", robots: { index: false } };

export default async function ColorPickerPage() {
  const { user } = await requireToolPage("color-picker", "/color-picker");
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Chọn màu</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chọn màu và lấy mã HEX, RGB, HSL. Có gợi ý phối màu và kiểm tra chữ trên màu nền có dễ đọc không.</p>
      </div>
      <ColorPicker userId={user.id} />
    </main>
  );
}
