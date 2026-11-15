import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getCloudUserProps, getStudioConfig } from "@/modules/ai-image-studio/config";
import { GenerateStudio } from "@/modules/ai-image-studio/components/GenerateStudio";

export const metadata: Metadata = { title: "Tạo ảnh" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 2000) : undefined);

export default async function GeneratePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ user }, config, sp] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/generate"), getStudioConfig(), searchParams]);
  const cloudUser = await getCloudUserProps(user, config);
  const remix = one(sp.remix);
  return <GenerateStudio userId={user.id} config={config} {...cloudUser} remixId={remix && /^[0-9a-f-]{36}$/.test(remix) ? remix : undefined} initialPrompt={one(sp.prompt)} />;
}
