"use client";

import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CornerDownLeft,
  House,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/core/actions/auth";
import type { HubUser } from "@/core/auth/session";
import { TOOLS, TOOL_CATEGORY_LABEL, roleLabel, type ToolCategory, type ToolKey } from "@/core/tools/registry";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/core/utils";
import { ADMIN_NAV_GROUPS, NAV_ORDER, TOOL_NAV, customerNav, isActive, type NavLink } from "./nav";

type Group = { key: ToolKey | `admin:${string}` | "workspace"; name: string; href: string; icon: LucideIcon; accent: string; links: NavLink[]; category?: ToolCategory };

const isTool = (g: Group) => !!g.category;

const COLLAPSE_KEY = "hub-sidebar-collapsed";
const COLLAPSE_EVENT = "hub-sidebar-collapsed-change";

// "Thu gọn sidebar" lives in localStorage; read through useSyncExternalStore so the server render (expanded) hydrates cleanly.
const collapsedStore = {
  subscribe(cb: () => void) {
    window.addEventListener("storage", cb);
    window.addEventListener(COLLAPSE_EVENT, cb);
    return () => {
      window.removeEventListener("storage", cb);
      window.removeEventListener(COLLAPSE_EVENT, cb);
    };
  },
  get() {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  },
  set(value: boolean) {
    try {
      localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
    } catch {
      /* storage blocked: nothing to remember */
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  },
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

function buildGroups(user: HubUser, docsLinks: string[]): { groups: Group[]; locked: Group[] } {
  const groups: Group[] = [];
  const locked: Group[] = [];
  for (const key of NAV_ORDER) {
    const tool = TOOLS.find((t) => t.key === key);
    if (!tool) continue;
    let links = [...TOOL_NAV[key]];
    if (key === "docs") links = [...links.filter((l) => docsLinks.includes(l.href)), { href: "/docs", label: "Các dự án tài liệu", icon: BookOpen, exact: true }];
    links = links.filter((l) => !l.roles || l.roles.includes(user.tools[key] ?? ""));
    const group: Group = { key, name: tool.name, href: tool.href, icon: tool.icon, accent: tool.accent, links, category: tool.category };
    (user.tools[key] ? groups : locked).push(group);
  }
  if (user.systemRole === "SUPER_ADMIN") {
    for (const g of ADMIN_NAV_GROUPS) {
      groups.push({ key: `admin:${g.key}`, name: g.name, href: g.links[0].href, icon: g.links[0].icon ?? ShieldCheck, accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300", links: [...g.links] });
    }
  }
  if (user.isCustomer) {
    groups.push({ key: "workspace", name: "Tài khoản của đội", href: "/billing", icon: ShieldCheck, accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300", links: customerNav(user.workspaceRole === "OWNER") });
  }
  return { groups, locked };
}

const groupActive = (pathname: string, g: Group) => g.links.some((l) => isActive(pathname, l));

export function AppShell({ user, docsLinks, children }: { user: HubUser; docsLinks: string[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const { groups, locked } = useMemo(() => buildGroups(user, docsLinks), [user, docsLinks]);
  const collapsed = useSyncExternalStore(collapsedStore.subscribe, collapsedStore.get, () => false);
  const toggleCollapsed = () => collapsedStore.set(!collapsed);
  // The mobile drawer remembers the page it was opened on, so it closes by itself after navigating.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const mobileOpen = drawerPath === pathname;
  const setMobileOpen = (open: boolean) => setDrawerPath(open ? pathname : null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Ctrl/⌘ + K opens the quick switcher
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const crumbs = useMemo(() => {
    if (pathname === "/") return ["Trang chủ"];
    if (pathname.startsWith("/account")) return ["Tài khoản của tôi"];
    if (pathname === "/today") return ["Hôm nay"];
    if (pathname.startsWith("/tinh")) return ["Máy tính"];
    for (const g of groups) {
      const link = [...g.links].sort((a, b) => b.href.length - a.href.length).find((l) => isActive(pathname, l));
      if (link) return link.label === g.name ? [g.name] : [g.name, link.label];
    }
    return [];
  }, [pathname, groups]);

  return (
    <div className="flex min-h-screen">
      {/* desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r bg-sidebar transition-[width] duration-200 md:block",
          collapsed ? "w-[68px]" : "w-64",
        )}
      >
        <SidebarBody user={user} groups={groups} locked={locked} pathname={pathname} collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      {/* mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Đóng menu" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] border-r bg-sidebar shadow-xl">
            <SidebarBody user={user} groups={groups} locked={locked} pathname={pathname} collapsed={false} onClose={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md">
          <button type="button" aria-label="Mở menu" className="-ml-1 grid size-9 place-items-center rounded-md hover:bg-muted md:hidden" onClick={() => setMobileOpen(true)}>
            <Menu className="size-5" />
          </button>
          <nav aria-label="Vị trí" className="flex min-w-0 items-center gap-1.5 text-sm">
            {crumbs.map((c, i) => (
              <span key={c} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
                <span className={cn("truncate", i === crumbs.length - 1 ? "font-medium" : "text-muted-foreground")}>{c}</span>
              </span>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Search className="size-4" />
              <span className="hidden sm:inline">Tìm nhanh...</span>
              <kbd className="ml-2 hidden rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] lg:inline">Ctrl K</kbd>
            </button>
            <InstallAppButton />
            <ThemeToggle />
          </div>
        </header>
        <div className="min-w-0 flex-1">{children}</div>
      </div>

      {paletteOpen && <QuickSwitcher groups={groups} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

function SidebarBody({
  user,
  groups,
  locked,
  pathname,
  collapsed,
  onToggle,
  onClose,
}: {
  user: HubUser;
  groups: Group[];
  locked: Group[];
  pathname: string;
  collapsed: boolean;
  onToggle?: () => void;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups.filter((g) => groupActive(pathname, g)).map((g) => g.key)));
  const [seenPath, setSeenPath] = useState(pathname);

  // after navigating, the group of the new page is expanded (state adjusted during render, no effect needed)
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    const active = groups.find((g) => groupActive(pathname, g));
    if (active && !open.has(active.key)) setOpen(new Set(open).add(active.key));
  }

  const toggle = (key: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const tools = groups.filter((g) => isTool(g) && g.category !== "game");
  const games = groups.filter((g) => g.category === "game");
  const admin = groups.filter((g) => !isTool(g));

  const renderGroup = (g: Group) => {
    const active = groupActive(pathname, g);
    if (collapsed) {
      return (
        <Link
          key={g.key}
          href={g.href}
          title={g.name}
          aria-current={active ? "page" : undefined}
          className={cn("mx-auto grid size-10 place-items-center rounded-lg transition", active ? g.accent : "text-muted-foreground hover:bg-muted hover:text-foreground")}
        >
          <g.icon className="size-[18px]" />
        </Link>
      );
    }
    const isOpen = open.has(g.key);
    return (
      <div key={g.key}>
        <button
          type="button"
          onClick={() => toggle(g.key)}
          aria-expanded={isOpen}
          className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-muted", active ? "font-semibold text-foreground" : "text-foreground/80")}
        >
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", g.accent)}>
            <g.icon className="size-4" />
          </span>
          <span className="flex-1 truncate text-left">{g.name}</span>
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} />
        </button>
        {isOpen && (
          <ul className="ml-[22px] mt-0.5 space-y-0.5 border-l pl-2.5">
            {g.links.map((l) => {
              const on = isActive(pathname, l);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition",
                      on ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {on && <span className="absolute -left-[11px] top-1.5 bottom-1.5 w-0.5 rounded-full bg-primary" />}
                    <l.icon className="size-3.5 shrink-0" />
                    <span className="truncate">{l.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 shrink-0 items-center gap-2 border-b", collapsed ? "justify-center px-2" : "px-4")}>
        <Link href="/" className="flex min-w-0 items-center gap-2.5 font-semibold" title="IT Tool Hub">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã có kích thước cố định */}
          <img src="/icons/icon-192.png" alt="" width={32} height={32} className="size-8 shrink-0 rounded-lg" />
          {!collapsed && <span className="truncate">IT Tool Hub</span>}
        </Link>
        {!collapsed && onToggle && (
          <button type="button" onClick={onToggle} aria-label="Thu gọn sidebar" title="Thu gọn sidebar" className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <PanelLeftClose className="size-4" />
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Đóng menu" className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </button>
        )}
      </div>

      <nav className={cn("flex-1 space-y-1 overflow-y-auto py-3", collapsed ? "px-2" : "px-3")} aria-label="Điều hướng chính">
        {collapsed ? (
          <Link href="/" title="Trang chủ" className={cn("mx-auto grid size-10 place-items-center rounded-lg transition", pathname === "/" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <House className="size-[18px]" />
          </Link>
        ) : (
          <Link
            href="/"
            className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition", pathname === "/" ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-muted")}
          >
            <span className="grid size-7 place-items-center rounded-md bg-muted text-muted-foreground"><House className="size-4" /></span>
            Trang chủ
          </Link>
        )}

        {[
          { href: "/today", label: "Hôm nay", icon: Sun },
          { href: "/tinh", label: "Máy tính", icon: Calculator },
        ].map((l) => {
          const on = pathname === l.href || pathname.startsWith(`${l.href}/`);
          return collapsed ? (
            <Link key={l.href} href={l.href} title={l.label} className={cn("mx-auto grid size-10 place-items-center rounded-lg transition", on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <l.icon className="size-[18px]" />
            </Link>
          ) : (
            <Link key={l.href} href={l.href} className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition", on ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-muted")}>
              <span className="grid size-7 place-items-center rounded-md bg-muted text-muted-foreground"><l.icon className="size-4" /></span>
              {l.label}
            </Link>
          );
        })}

        {tools.length > 0 && <SectionLabel collapsed={collapsed}>{TOOL_CATEGORY_LABEL.tool}</SectionLabel>}
        {tools.map(renderGroup)}

        {games.length > 0 && <SectionLabel collapsed={collapsed}>{TOOL_CATEGORY_LABEL.game}</SectionLabel>}
        {games.map(renderGroup)}

        {admin.length > 0 && <SectionLabel collapsed={collapsed}>Quản trị</SectionLabel>}
        {admin.map(renderGroup)}

        {!collapsed && locked.length > 0 && (
          <>
            <SectionLabel collapsed={false}>{user.isCustomer ? "Mở khóa thêm" : "Chưa có quyền"}</SectionLabel>
            {locked.map((g) => user.isCustomer ? (
              <Link key={g.key} href={`/upgrade/${g.key}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted">
                <span className="grid size-7 place-items-center rounded-md bg-muted/60"><g.icon className="size-4" /></span>
                <span className="flex-1 truncate">{g.name}</span>
                <Lock className="size-3.5" />
              </Link>
            ) : (
              <p key={g.key} title="Liên hệ Super Admin để được cấp quyền" className="flex items-center gap-2.5 px-2 py-1.5 text-sm text-muted-foreground/70">
                <span className="grid size-7 place-items-center rounded-md bg-muted/60"><g.icon className="size-4" /></span>
                <span className="flex-1 truncate">{g.name}</span>
                <Lock className="size-3.5" />
              </p>
            ))}
          </>
        )}
      </nav>

      {collapsed && onToggle && (
        <button type="button" onClick={onToggle} aria-label="Mở rộng sidebar" title="Mở rộng sidebar" className="mx-auto mb-2 grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
          <PanelLeftOpen className="size-[18px]" />
        </button>
      )}

      <UserMenu user={user} collapsed={collapsed} />
    </div>
  );
}

function SectionLabel({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  if (collapsed) return <div className="mx-auto my-2 h-px w-8 bg-border" />;
  return <p className="px-2 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">{children}</p>;
}

function UserMenu({ user, collapsed }: { user: HubUser; collapsed: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);
  const roles = (Object.keys(user.tools) as ToolKey[]).map((k) => `${TOOLS.find((t) => t.key === k)?.name}: ${roleLabel(k, user.tools[k])}`);

  return (
    <details ref={ref} className="group relative shrink-0 border-t p-2">
      <summary
        title={collapsed ? user.name : undefined}
        className={cn("flex cursor-pointer list-none items-center gap-2.5 rounded-lg p-1.5 hover:bg-muted [&::-webkit-details-marker]:hidden", collapsed && "justify-center")}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-xs font-semibold text-white">{initials(user.name)}</span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium">{user.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{user.systemRole === "SUPER_ADMIN" ? "Super Admin" : user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </>
        )}
      </summary>
      <div className={cn("absolute bottom-full z-50 mb-1 w-60 rounded-lg border bg-popover p-1 text-sm shadow-lg", collapsed ? "left-2" : "left-2 right-2 w-auto")}>
        <div className="border-b px-2 py-2">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          {roles.length > 0 && <p className="mt-1 line-clamp-3 text-[11px] text-muted-foreground">{roles.join(" · ")}</p>}
        </div>
        <Link href="/account" className="mt-1 flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted">
          <UserRound className="size-4" /> Tài khoản của tôi
        </Link>
        <form action={logout}>
          <button type="submit" className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-destructive hover:bg-muted">
            <LogOut className="size-4" /> Đăng xuất
          </button>
        </form>
      </div>
    </details>
  );
}

/** Ctrl+K: jump to any page the user can open. */
function QuickSwitcher({ groups, onClose }: { groups: Group[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const items = useMemo(() => {
    const all = [
      { href: "/", label: "Trang chủ", group: "IT Tool Hub", icon: House },
      ...groups.flatMap((g) => g.links.map((l) => ({ href: l.href, label: l.label, group: g.name, icon: l.icon }))),
      { href: "/account", label: "Tài khoản của tôi", group: "Cá nhân", icon: UserRound },
    ];
    const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
    const words = norm(q).split(/\s+/).filter(Boolean);
    return all.filter((i) => words.every((w) => norm(`${i.group} ${i.label}`).includes(w)));
  }, [groups, q]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Tìm nhanh">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-xl border bg-popover shadow-2xl">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && items[index]) go(items[index].href);
            }}
            placeholder="Đi tới trang... (vd: dự án, nhận dạng, nhật ký)"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {items.map((it, i) => (
            <li key={`${it.group}-${it.href}`}>
              <button
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => go(it.href)}
                className={cn("flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm", i === index && "bg-accent text-accent-foreground")}
              >
                <it.icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{it.label}</span>
                <span className="text-xs text-muted-foreground">{it.group}</span>
                {i === index && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Không tìm thấy trang phù hợp.</li>}
        </ul>
      </div>
    </div>
  );
}
