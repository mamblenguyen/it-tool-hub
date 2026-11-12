import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Phân tích dự án", template: "%s · Phân tích dự án" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ProjectAnalyzerLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("project-analyzer", "/project-analyzer");
  return children;
}
