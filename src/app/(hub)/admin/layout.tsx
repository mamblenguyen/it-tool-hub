import type { Metadata } from "next";
import { requireSuperAdminPage } from "@/core/auth/session";

export const metadata: Metadata = { title: { default: "Quản trị Hub", template: "%s · Quản trị Hub" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Menu con (Người dùng, Nhật ký) nằm ở sidebar trái — xem src/components/shell/nav.ts
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdminPage("/admin/users");
  return <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">{children}</main>;
}
