import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: "Đi chợ & Hôm nay ăn gì", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DiChoLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("di-cho", "/di-cho");
  return children;
}
