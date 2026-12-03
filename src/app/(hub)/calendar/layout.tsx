import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Lịch & Nhắc việc", template: "%s · Lịch & Nhắc việc" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CalendarLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("calendar", "/calendar");
  return <div className="mx-auto max-w-6xl px-2 py-3 md:px-5">{children}</div>;
}
