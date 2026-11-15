import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { OverviewStudio } from "@/modules/ai-image-studio/components/OverviewStudio";

export default async function AiImageStudioPage() {
  const [{ user }, config] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio"), getStudioConfig()]);
  return <OverviewStudio userId={user.id} config={config} />;
}
