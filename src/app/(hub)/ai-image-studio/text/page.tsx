import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { TextStudio } from "@/modules/ai-image-studio/components/TextStudio";

export const metadata: Metadata = { title: "Sửa chữ trên ảnh" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ user }, config, sp] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/text"), getStudioConfig(), searchParams]);
  const image = typeof sp.image === "string" && /^[0-9a-f-]{36}$/.test(sp.image) ? sp.image : undefined;
  return <TextStudio userId={user.id} config={config} initialImageId={image} />;
}
