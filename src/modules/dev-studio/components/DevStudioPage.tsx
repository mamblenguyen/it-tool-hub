"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { Binary, Braces, Code2, KeyRound, Regex, ShieldCheck } from "lucide-react";
import { cn } from "@/core/utils";

type TabItem = {
  href: string;
  label: string;
  icon: typeof Braces;
  exact?: boolean;
};

const TABS: readonly TabItem[] = [
  { href: "/dev-studio", label: "Format & Chuyển đổi", icon: Braces, exact: true },
  { href: "/dev-studio/jwt", label: "JWT Inspector", icon: KeyRound },
  { href: "/dev-studio/regex", label: "Regex Tester", icon: Regex },
  { href: "/dev-studio/encoder", label: "Base64 & URL", icon: Binary },
  { href: "/dev-studio/crypto", label: "Hash & Crypto", icon: ShieldCheck },
];

export function DevStudioPage({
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
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <Code2 className="size-6" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>

      {/* Sub-tabs navigation */}
      <nav className="flex flex-wrap gap-1.5 rounded-lg border bg-muted/40 p-1" aria-label="Dev Studio Tabs">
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
