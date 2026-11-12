import type { Metadata } from "next";
import { requireStaff } from "@/modules/docs/admin";

export const metadata: Metadata = { title: { default: "Quản trị", template: "%s · Quản trị" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Menu con của Tài liệu API (lọc theo quyền) nằm ở sidebar trái — xem src/components/shell/nav.ts và src/app/(hub)/layout.tsx
export default async function DocsManageLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <main className="mx-auto max-w-6xl p-4 md:p-8">{children}</main>;
}
