import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = {
  title: { default: "Dev Toolbox & Format Studio", template: "%s · Dev Toolbox" },
  robots: { index: false },
};
export const dynamic = "force-dynamic";

export default async function DevStudioLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("dev-studio", "/dev-studio");
  return children;
}
