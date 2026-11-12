import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Nghe & điền từ", template: "%s · Nghe & điền từ" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ListenFillLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("listen-fill", "/listen-fill");
  return <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">{children}</main>;
}
