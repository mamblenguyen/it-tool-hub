import type { Metadata } from "next";
import Link from "@/components/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, Lock } from "lucide-react";
import { db } from "@/core/db";
import { listVisibleSpaces } from "@/modules/docs/auth/access";
import { getCurrentUser } from "@/modules/docs/auth/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tất cả dự án" };

const ROLE_LABEL = { ADMIN: "Quản trị", EDITOR: "Biên tập", REVIEWER: "Người duyệt" } as const;

export default async function Home() {
  const user = await getCurrentUser();
  const spaces = await listVisibleSpaces(user);
  // Visitors who cannot see anything are asked to sign in.
  if (!user && spaces.length === 0) redirect("/login");

  const [counts, pending, memberships] = await Promise.all([
    db.document.groupBy({ by: ["spaceId"], where: { status: "PUBLISHED", spaceId: { in: spaces.map((s) => s.id) } }, _count: { _all: true } }),
    user ? db.document.groupBy({ by: ["spaceId"], where: { status: "IN_REVIEW", spaceId: { in: spaces.map((s) => s.id) } }, _count: { _all: true } }) : Promise.resolve([]),
    user ? db.spaceMember.findMany({ where: { userId: user.id } }) : Promise.resolve([]),
  ]);
  const count = (arr: { spaceId: string; _count: { _all: number } }[], id: string) => arr.find((c) => c.spaceId === id)?._count._all ?? 0;
  const roleOf = (id: string) => (user?.role === "ADMIN" ? "ADMIN" : memberships.find((m) => m.spaceId === id)?.role);

  // Đã đăng nhập: trang nằm trong khung của hub (sidebar + thanh trên, xem src/app/(hub)/layout.tsx) nên không cần header riêng.
  // Khách chưa đăng nhập (chỉ xem dự án công khai): hub layout không bọc khung, trang tự hiện header gọn.
  return (
    <div className={user ? undefined : "min-h-screen"}>
      {!user && (
        <header className="border-b">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>
            <span className="font-semibold">Tài liệu API</span>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <ThemeToggle />
              <Link href="/login?next=/docs" className="text-primary hover:underline">Đăng nhập</Link>
            </div>
          </div>
        </header>
      )}
      <main className={user ? "mx-auto max-w-6xl p-4 md:p-8" : "mx-auto max-w-5xl px-4 py-10"}>
        <h1 className="text-3xl font-bold tracking-tight">Dự án</h1>
        <p className="mt-2 text-muted-foreground">Chọn một dự án để xem tài liệu và API Reference.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {spaces.map((s) => {
            const role = roleOf(s.id);
            const waiting = count(pending, s.id);
            return (
              <li key={s.id}>
                <Link href={`/docs/${s.slug}`} className="group flex h-full flex-col rounded-xl border bg-card shadow-xs p-5 hover:bg-muted">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{s.title}</h2>
                    {!s.isPublic && <Badge title="Chỉ thành viên"><Lock className="mr-1 size-3" /> Nội bộ</Badge>}
                    <ArrowRight className="ml-auto size-4 transition-transform group-hover:translate-x-1" />
                  </div>
                  {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-muted-foreground">
                    <span>{count(counts, s.id)} tài liệu đã xuất bản</span>
                    {role && <Badge tone="blue">{ROLE_LABEL[role]}</Badge>}
                    {waiting > 0 && role && <Badge tone="amber">{waiting} chờ duyệt</Badge>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        {spaces.length === 0 && <p className="mt-8 text-muted-foreground">Bạn chưa được thêm vào dự án nào. Hãy liên hệ quản trị viên.</p>}
      </main>
    </div>
  );
}
