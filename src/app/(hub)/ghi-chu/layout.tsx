import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: "Ghi chú nhanh", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function GhiChuLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("ghi-chu", "/ghi-chu");
  return children;
}
