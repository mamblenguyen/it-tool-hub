import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getStudioConfig, getUserQuota } from "@/modules/ai-image-studio/config";
import { ModelsStudio } from "@/modules/ai-image-studio/components/ModelsStudio";

export const metadata: Metadata = { title: "Mô hình & dịch vụ" };

export default async function Page() {
  const [{ user }, config] = await Promise.all([requireToolPage("ai-image-studio", "/ai-image-studio/models"), getStudioConfig()]);
  const quota = config.cloud.configured ? await getUserQuota(user.id, config) : null;
  return <ModelsStudio config={config} isAdmin={user.systemRole === "SUPER_ADMIN"} quota={quota} />;
}
