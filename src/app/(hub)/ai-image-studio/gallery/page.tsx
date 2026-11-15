import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { GalleryStudio } from "@/modules/ai-image-studio/components/GalleryStudio";

export const metadata: Metadata = { title: "Thư viện ảnh" };

export default async function Page() {
  const [{ user }, config] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/gallery"), getStudioConfig()]);
  return <GalleryStudio userId={user.id} galleryLimit={config.galleryLimit} />;
}
