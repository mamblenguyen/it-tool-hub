"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { Database, FileCode2, Network, Terminal } from "lucide-react";
import { cn } from "@/core/utils";

type TabItem = {
  href: string;
  label: string;
  icon: typeof Network;
  exact?: boolean;
};

const TABS: readonly TabItem[] = [
  { href: "/db-studio", label: "Sơ đồ ERD", icon: Network, exact: true },
  { href: "/db-studio/converter", label: "Chuyển đổi Schema", icon: FileCode2 },
  { href: "/db-studio/mock-data", label: "Sinh dữ liệu mẫu (Mock Data)", icon: Database },
  { href: "/db-studio/sql", label: "SQL Formatter & Builder", icon: Terminal },
];

export function DbStudioPage({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 space-y-6">
      <header className="flex flex-col gap-4 border-b pb-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Database className="size-6" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>

      {/* Sub-tabs navigation */}
      <nav className="flex flex-wrap gap-1.5 rounded-lg border bg-muted/40 p-1" aria-label="Database Studio Tabs">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-card/50 hover:text-foreground"
              )}
            >
              <Icon className="size-4" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      <section className="space-y-6">{children}</section>
    </main>
  );
}
