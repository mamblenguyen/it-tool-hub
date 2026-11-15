import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { BackgroundStudio } from "@/modules/ai-image-studio/components/BackgroundStudio";

export const metadata: Metadata = { title: "Xoá nền" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ user }, config, sp] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/background"), getStudioConfig(), searchParams]);
  const image = typeof sp.image === "string" && /^[0-9a-f-]{36}$/.test(sp.image) ? sp.image : undefined;
  return <BackgroundStudio userId={user.id} config={config} initialImageId={image} />;
}
