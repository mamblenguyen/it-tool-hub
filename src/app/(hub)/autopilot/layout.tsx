import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Autopilot", template: "%s · Autopilot" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AutopilotLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("autopilot", "/autopilot");
  return children;
}
