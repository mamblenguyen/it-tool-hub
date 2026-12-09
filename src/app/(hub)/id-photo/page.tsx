import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { modelById } from "@/modules/ai-image-studio/lib/models";
import { IdPhoto } from "@/modules/id-photo/IdPhoto";

export const metadata: Metadata = { title: "Làm ảnh thẻ", robots: { index: false } };

export default async function IdPhotoPage() {
  await requireToolPage("id-photo", "/id-photo");
  const config = await getStudioConfig();
  const model = modelById(config.bgModel)!;
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Làm ảnh thẻ</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chọn ảnh chân dung, chọn khổ và màu nền. Tự tách nền, cắt đúng tỉ lệ và xếp thành tờ in 10×15 cm.</p>
      </div>
      <IdPhoto host={config.host} repo={model.repo} maxMb={config.maxInputMb} maxMp={config.maxInputMp} />
    </main>
  );
}
