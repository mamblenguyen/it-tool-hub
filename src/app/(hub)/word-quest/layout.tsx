import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "365 Word Quest", template: "%s · 365 Word Quest" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WordQuestLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("word-quest", "/word-quest");
  return <main className="mx-auto max-w-7xl px-3 py-4 md:px-6">{children}</main>;
}
