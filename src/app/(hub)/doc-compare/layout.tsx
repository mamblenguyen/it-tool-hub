import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "So sánh tài liệu", template: "%s · So sánh tài liệu" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DocCompareLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("doc-compare", "/doc-compare");
  return children;
}
