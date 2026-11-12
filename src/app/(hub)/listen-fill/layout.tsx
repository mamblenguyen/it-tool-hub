import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { ProgressSync } from "@/modules/listen-fill/components/ProgressSync";

export const metadata: Metadata = { title: { default: "Nghe & điền từ", template: "%s · Nghe & điền từ" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ListenFillLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireToolPage("listen-fill", "/listen-fill");
  const saved = await getUserToolData(user.id, "listen-fill", "progress");
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <ProgressSync userId={user.id} saved={saved} />
      {children}
    </main>
  );
}
