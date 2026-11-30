import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
export const metadata: Metadata = { title: { default: "Rolling Block 3D", template: "%s · Rolling Block 3D" }, robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function RollingBlockLayout({ children }: { children: React.ReactNode }) { await requireToolPage("rolling-block", "/rolling-block"); return <div className="mx-auto max-w-7xl px-2 py-3 md:px-5">{children}</div>; }
