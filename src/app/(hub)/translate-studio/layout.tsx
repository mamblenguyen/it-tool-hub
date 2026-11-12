import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "365 Translate Studio", template: "%s · 365 Translate Studio" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TranslateStudioLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("translate-studio", "/translate-studio");
  return children;
}
