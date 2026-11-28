import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Bản tin", template: "%s · Bản tin" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NewsLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("news", "/news");
  return children;
}
