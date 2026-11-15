import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getCloudUserProps, getStudioConfig } from "@/modules/ai-image-studio/config";
import { EditStudio } from "@/modules/ai-image-studio/components/EditStudio";

export const metadata: Metadata = { title: "Biến thể" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ user }, config, sp] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/variations"), getStudioConfig(), searchParams]);
  const cloudUser = await getCloudUserProps(user, config);
  const image = typeof sp.image === "string" && /^[0-9a-f-]{36}$/.test(sp.image) ? sp.image : undefined;
  return <EditStudio userId={user.id} config={config} initialImageId={image} mode="variations" {...cloudUser} />;
}
