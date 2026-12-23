import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: "Theo dõi thói quen", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ThoiQuenLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("thoi-quen", "/thoi-quen");
  return children;
}
