import Link from "@/components/link";
import { BookOpen } from "lucide-react";
import { db } from "@/core/db";
import { getNavTree } from "@/modules/docs/services/documents";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getApiOutline, resolveApiVersion } from "@/modules/docs/services/api-reference";
import { Sidebar } from "@/modules/docs/components/docs/sidebar";
import { SearchDialog } from "@/modules/docs/components/docs/search-dialog";
import { MobileNav } from "@/modules/docs/components/docs/mobile-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { safeUrl } from "@/core/url";
import { formatDate, formatDayMonth, latestDate } from "@/core/utils";
import { splitByVersion } from "@/modules/docs/lib/version-sections";

export default async function SpaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ space: string }> }) {
  const { space: spaceSlug } = await params;
  // Visibility is enforced here: private projects require a login and membership.
  const { space, user, isMember } = await viewerSpace(spaceSlug);

  const [tree, { current, versions: apiSets }, navItems] = await Promise.all([
    getNavTree(space.id, isMember),
    resolveApiVersion(space.id),
    db.navItem.findMany({ where: { spaceId: space.id }, orderBy: { position: "asc" } }),
  ]);
  const groups = current ? await getApiOutline(current.id, isMember) : [];
  const sidebar = (
    <Sidebar
      spaceSlug={space.slug}
      tree={tree}
      apiVersion={current?.label}
      showApiVersion={apiSets.length > 1}
      api={groups.map((g) => {
        // The module shows its newest version instead of a date: "v1.1.0", with the date in the tooltip.
        const latest = splitByVersion(g.endpoints)[0];
        const last = latestDate(g.endpoints.map((e) => e.changedAt ?? e.updatedAt));
        const version = latest?.label ? (/^\d/.test(latest.label) ? `v${latest.label}` : latest.label) : undefined;
        return {
          slug: g.slug,
          title: g.title,
          endpoints: g.endpoints.map(({ slug, method, path, summary, deprecated, updatedAt, changeKind, breaking, changedAt, versionLabel, revision, revisions }) => ({
            slug, method, path, summary, deprecated, updatedAt: updatedAt.toISOString(), changeKind, breaking, changedAt: changedAt?.toISOString() ?? null, versionLabel,
            // every version of the endpoint (only what the sidebar shows), for the version menu
            states: [
              ...revisions.map((r) => ({
                revision: r.revision, versionLabel: r.versionLabel, changeKind: r.changeKind, breaking: r.breaking, current: false,
                summary: typeof (r.snapshot as { summary?: unknown } | null)?.summary === "string" ? (r.snapshot as { summary: string }).summary : summary,
              })),
              { revision, versionLabel, changeKind, breaking, current: true, summary },
            ],
          })),
          updated: version ?? (last ? formatDayMonth(last) : undefined),
          updatedFull: [version && `Phiên bản mới nhất ${version}`, last && `cập nhật ${formatDate(last)}`].filter(Boolean).join(" · ") || undefined,
        };
      })}
    />
  );
  const header = navItems.filter((n) => n.location === "HEADER" && safeUrl(n.url));
  const footer = navItems.filter((n) => n.location === "FOOTER" && safeUrl(n.url));

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4">
          <MobileNav>{sidebar}</MobileNav>
          <Link href="/docs" aria-label="Tất cả dự án" className="text-sm text-muted-foreground hover:text-foreground">Dự án</Link>
          <span className="text-muted-foreground">/</span>
          <Link href={`/docs/${space.slug}`} className="flex items-center gap-2 font-semibold">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>
            <span className="hidden sm:inline">{space.title}</span>
          </Link>
          <nav className="ml-4 hidden items-center gap-4 text-sm md:flex" aria-label="Menu chính">
            {header.map((n) => (
              <Link key={n.id} href={safeUrl(n.url)!} className="text-muted-foreground hover:text-foreground">{n.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex flex-1 items-center justify-end gap-2">
            <SearchDialog />
            <ThemeToggle />
            <Link href={user ? "/docs/manage" : `/login?next=/docs/${space.slug}`} className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">{user ? "Quản trị" : "Đăng nhập"}</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[90rem] gap-8 px-4">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-64 shrink-0 overflow-y-auto py-6 pr-2 lg:block">{sidebar}</aside>
        <main className="min-w-0 flex-1 py-8">{children}</main>
      </div>

      <footer className="border-t py-6 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-4 px-4">
          <span>© {new Date().getFullYear()} {space.title}</span>
          {footer.map((n) => (
            <a key={n.id} href={safeUrl(n.url)!} className="hover:text-foreground">{n.label}</a>
          ))}
        </div>
      </footer>
    </div>
  );
}
