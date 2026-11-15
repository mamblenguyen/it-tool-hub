import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "AI Image Studio", template: "%s · AI Image Studio" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AiImageStudioLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("ai-image-studio", "/ai-image-studio");
  return children;
}
