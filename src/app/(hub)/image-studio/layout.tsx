import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Xử lý ảnh", template: "%s · Xử lý ảnh" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ImageStudioLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("image-studio", "/image-studio");
  return children;
}
