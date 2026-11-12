import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Luyện gõ phím", template: "%s · Luyện gõ phím" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SpeedTypingLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("speed-typing", "/speed-typing");
  return children;
}
