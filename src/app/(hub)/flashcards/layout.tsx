import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: "Thẻ ghi nhớ", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function FlashcardsLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("flashcards", "/flashcards");
  return children;
}
