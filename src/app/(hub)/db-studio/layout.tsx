import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = {
  title: { default: "Database & Schema Studio", template: "%s · Database Studio" },
  robots: { index: false },
};
export const dynamic = "force-dynamic";

export default async function DbStudioLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("db-studio", "/db-studio");
  return children;
}
