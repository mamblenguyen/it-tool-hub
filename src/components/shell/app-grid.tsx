"use client";

import { useState } from "react";
import Link from "@/components/link";
import { Search, type LucideIcon } from "lucide-react";
import { TOOLS, type ToolKey } from "@/core/tools/registry";
import { cn } from "@/core/utils";
import { MEGA_GROUPS, UTILITY_NAV } from "./nav";

export type AppIcon = { href: string; name: string; icon: LucideIcon; accent: string };
export type AppSection = { id: string; label: string; apps: AppIcon[] };

/** Màu nền đậm của icon, lấy theo tên màu trong `accent` của tool. Viết đủ lớp để Tailwind nhận ra. */
const SOLID: Record<string, string> = {
  amber: "from-amber-400 to-orange-500",
  blue: "from-blue-400 to-blue-600",
  cyan: "from-cyan-400 to-cyan-600",
  emerald: "from-emerald-400 to-emerald-600",
  fuchsia: "from-fuchsia-400 to-fuchsia-600",
  indigo: "from-indigo-400 to-indigo-600",
  orange: "from-orange-400 to-orange-600",
  pink: "from-pink-400 to-pink-600",
  red: "from-red-400 to-red-600",
  rose: "from-rose-400 to-rose-600",
  sky: "from-sky-400 to-sky-600",
  slate: "from-slate-500 to-slate-700",
  teal: "from-teal-400 to-teal-600",
  violet: "from-violet-400 to-violet-600",
  yellow: "from-yellow-400 to-amber-500",
  green: "from-green-400 to-green-600",
};
export const solidOf = (accent: string) => SOLID[/bg-([a-z]+)-/.exec(accent)?.[1] ?? ""] ?? SOLID.slate;

/** Tool người dùng mở được (xếp theo nhóm của menu) và mọi tiện ích công khai (xếp theo nhóm trong catalog). */
export function appSections(owned: readonly ToolKey[]): AppSection[] {
  const app = (key: ToolKey): AppIcon[] => {
    const t = TOOLS.find((x) => x.key === key);
    return t && owned.includes(key) ? [{ href: t.href, name: t.name, icon: t.icon, accent: t.accent }] : [];
  };
  const grouped = new Set<string>(MEGA_GROUPS.flatMap((g) => g.tools));
  const sections: AppSection[] = [
    ...MEGA_GROUPS.map((g) => ({ id: g.id, label: g.label, apps: g.tools.flatMap(app) })),
    { id: "other", label: "Khác", apps: owned.filter((k) => !grouped.has(k)).flatMap(app) },
    ...[...new Set(UTILITY_NAV.map((u) => u.group))].map((group) => ({
      id: `util-${group}`,
      label: `Tiện ích · ${group}`,
      apps: UTILITY_NAV.filter((u) => u.group === group).map((u) => ({ href: u.href, name: u.label, icon: u.icon, accent: u.accent })),
    })),
  ];
  return sections.filter((s) => s.apps.length > 0);
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

/** Lưới icon như màn hình điện thoại: 4 cột trên máy hẹp, tự thêm cột khi rộng. */
export function AppGrid({ owned }: { owned: ToolKey[] }) {
  const [query, setQuery] = useState("");
  const words = fold(query).split(/\s+/).filter(Boolean);
  const sections = appSections(owned)
    .map((s) => ({ ...s, apps: s.apps.filter((a) => words.every((w) => fold(a.name).includes(w))) }))
    .filter((s) => s.apps.length > 0);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-3 py-5 md:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">Tất cả công cụ</h1>
        <label className="relative block sm:w-72">
          <span className="sr-only">Tìm công cụ</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm công cụ…" className="h-10 w-full rounded-full border bg-card pl-9 pr-3 text-base outline-none focus:ring-2 focus:ring-ring sm:text-sm" />
        </label>
      </div>
      {sections.length === 0 && <p className="text-sm text-muted-foreground">Không tìm thấy công cụ nào.</p>}
      {sections.map((s) => (
        <section key={s.id} aria-label={s.label}>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</h2>
          <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
            {s.apps.map((a) => (
              <li key={a.href}>
                <Link href={a.href} title={a.name} className="group flex flex-col items-center gap-1.5 rounded-xl p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className={cn("grid size-14 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md transition group-hover:-translate-y-0.5 group-hover:shadow-lg group-active:scale-95 sm:size-16", solidOf(a.accent))}>
                    <a.icon className="size-7 sm:size-8" />
                  </span>
                  <span className="line-clamp-2 w-full break-words text-center text-[11px] leading-tight sm:text-xs">{a.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
