import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Battleship Arena", template: "%s · Battleship Arena" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BattleshipLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("battleship", "/battleship");
  return <main className="mx-auto max-w-[1600px] px-3 py-4 md:px-5">{children}</main>;
}

