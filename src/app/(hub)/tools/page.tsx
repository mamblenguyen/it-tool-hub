import type { Metadata } from "next";
import { requirePageUser } from "@/core/auth/session";
import type { ToolKey } from "@/core/tools/registry";
import { AppGrid } from "@/components/shell/app-grid";

export const metadata: Metadata = { title: "Tất cả công cụ", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AllToolsPage() {
  const user = await requirePageUser("/tools");
  return <AppGrid owned={Object.keys(user.tools) as ToolKey[]} />;
}
