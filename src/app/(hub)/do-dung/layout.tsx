import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: "Xe & đồ dùng", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DoDungLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("do-dung", "/do-dung");
  return children;
}
