"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calculator, ChevronDown, ChevronRight, Lock, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { cn } from "@/core/utils";
import { MEGA_GROUPS, UTILITY_NAV, isActive, type NavLink } from "./nav";

/** Một tool (hoặc một nhóm quản trị) trong menu: tên, mô tả ngắn và các trang con. */
export type MegaItem = { key: string; name: string; description: string; href: string; icon: LucideIcon; accent: string; links: NavLink[]; locked?: "upgrade" | "admin"; showLinks?: boolean };
export type Mega = { id: string; label: string; hint: string; icon: LucideIcon; accent: string; items: MegaItem[]; /** liên kết "xem tất cả" ở đầu bảng */ all?: { href: string; label: string } };

const itemActive = (pathname: string, it: MegaItem) => !it.locked && it.links.some((l) => isActive(pathname, l));
const megaActive = (pathname: string, m: Mega) => m.items.some((it) => itemActive(pathname, it));

/** Các tiện ích tính toán công khai, dạng mục của mega menu. */
export const utilityItems = (): MegaItem[] =>
  UTILITY_NAV.map((u) => ({ key: u.href, name: u.label, description: u.description, href: u.href, icon: u.icon, accent: u.accent, links: [{ href: u.href, label: u.label, icon: u.icon, exact: true }] }));

/** Xếp các tool vào nhóm. Tool chưa có nhóm đi vào "Khác"; nhóm rỗng bị bỏ. */
export function buildMegas(unlocked: MegaItem[], locked: MegaItem[], admin: MegaItem[], utilities: MegaItem[] = []): Mega[] {
  const all = [...unlocked, ...locked];
  const megas: Mega[] = MEGA_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    hint: g.hint,
    icon: g.icon,
    accent: g.accent,
    items: g.tools.map((k) => all.find((it) => it.key === k)).filter((it): it is MegaItem => !!it),
  }));
  const placed = new Set(MEGA_GROUPS.flatMap((g) => g.tools as readonly string[]));
  const other = all.filter((it) => !placed.has(it.key));
  if (other.length) megas.push({ id: "other", label: "Khác", hint: "Các công cụ còn lại", icon: Sparkles, accent: "bg-slate-500/10 text-slate-600 dark:text-slate-300", items: other });
  if (admin.length) megas.push({ id: "admin", label: "Quản trị", hint: "Kinh doanh, nội dung, hệ thống", icon: ShieldCheck, accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300", items: admin });
  // tiện ích miễn phí đứng đầu danh sách
  if (utilities.length) megas.unshift({ id: "util", label: "Tiện ích", hint: "Miễn phí, không cần đăng nhập", icon: Calculator, accent: "bg-teal-500/10 text-teal-600 dark:text-teal-300", items: utilities, all: { href: "/tinh", label: "Xem tất cả tiện ích" } });
  return megas.filter((m) => m.items.length > 0);
}

/** Thẻ của một tool trong bảng mega. Có trang con thì thu gọn được: mặc định đóng, riêng tool đang mở thì tự mở. */
function Card({ it, pathname }: { it: MegaItem; pathname: string }) {
  const active = itemActive(pathname, it);
  const subs = it.links.length > 1 || it.showLinks ? it.links : [];
  const [expanded, setExpanded] = useState(active);
  const body = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", it.accent)}>
        <it.icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{it.name}</span>
          {it.locked && <Lock className="size-3.5 shrink-0 text-muted-foreground" />}
        </span>
        {it.description && <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{it.description}</span>}
      </span>
    </>
  );
  const frame = cn("flex min-w-0 flex-1 gap-3 rounded-xl p-3 text-sm transition", active ? "bg-accent text-accent-foreground" : "hover:bg-muted");

  if (it.locked === "admin") {
    return <div title="Liên hệ Super Admin để được cấp quyền" className={cn(frame, "cursor-not-allowed opacity-55 hover:bg-transparent")}>{body}</div>;
  }
  if (it.locked === "upgrade") {
    return <Link href={`/upgrade/${it.key}`} className={cn(frame, "opacity-70")}>{body}</Link>;
  }
  const listId = `mega-subs-${it.key.replace(/[^a-z0-9]/gi, "-")}`;
  return (
    <div className={cn("rounded-xl", active && "bg-accent/40")}>
      <div className="flex items-start">
        <Link href={it.href} aria-current={active ? "page" : undefined} className={frame}>
          {body}
        </Link>
        {subs.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={`${expanded ? "Thu gọn" : "Mở"} ${subs.length} trang con của ${it.name}`}
            title={`${subs.length} trang con`}
            onClick={() => setExpanded((v) => !v)}
            className="mr-1 mt-2.5 flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <span className="tabular-nums">{subs.length}</span>
            <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
          </button>
        )}
      </div>
      {subs.length > 0 && expanded && (
        <ul id={listId} className="flex flex-wrap gap-1 px-3 pb-2 pl-[68px]">
          {subs.map((l) => {
            const on = isActive(pathname, l);
            return (
              <li key={l.href}>
                <Link href={l.href} aria-current={on ? "page" : undefined} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition", on ? "border-primary/40 bg-primary/10 font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                  <l.icon className="size-3" />
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Menu nhóm của sidebar.
 * - Thanh bên rộng / thu gọn (desktop): bấm một nhóm để mở bảng mega bên phải sidebar; rê chuột sang nhóm khác thì đổi bảng.
 * - Ngăn kéo điện thoại (`inline`): mở rộng tại chỗ như danh sách xếp lớp, vì bảng mega không đủ chỗ.
 */
export function MegaNav({ megas, pathname, collapsed, inline }: { megas: Mega[]; pathname: string; collapsed: boolean; inline?: boolean }) {
  // bảng đang mở gắn với trang lúc mở: chuyển trang thì tự đóng
  const [open, setOpen] = useState<{ id: string; path: string } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(megas.filter((m) => megaActive(pathname, m)).map((m) => m.id)));
  const [left, setLeft] = useState(0);
  const openId = open && open.path === pathname ? open.id : null;

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  const toggleOpen = (id: string, el: HTMLElement) => {
    if (openId === id) return setOpen(null);
    const aside = el.closest("aside");
    setLeft(aside ? Math.round(aside.getBoundingClientRect().right) : 0);
    setOpen({ id, path: pathname });
  };
  const hoverOpen = (id: string, el: HTMLElement) => {
    // chỉ đổi bảng khi đã có một bảng đang mở, tránh bật lên khi chuột chỉ lướt qua
    if (openId && openId !== id) toggleOpen(id, el);
  };

  if (inline) {
    return (
      <div className="space-y-1">
        {megas.map((m) => {
          const isOpen = expanded.has(m.id);
          return (
            <div key={m.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setExpanded((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-muted", megaActive(pathname, m) ? "font-semibold" : "text-foreground/80")}
              >
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", m.accent)}><m.icon className="size-4" /></span>
                <span className="flex-1 truncate text-left">{m.label}</span>
                <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} />
              </button>
              {isOpen && (
                <ul className="ml-[22px] mt-0.5 space-y-0.5 border-l pl-2.5">
                  {m.items.map((it) => (
                    <li key={it.key}>
                      {it.locked ? (
                        <Link href={it.locked === "upgrade" ? `/upgrade/${it.key}` : "#"} aria-disabled={it.locked === "admin"} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground/80">
                          <it.icon className="size-3.5 shrink-0" /><span className="flex-1 truncate">{it.name}</span><Lock className="size-3" />
                        </Link>
                      ) : (
                        <>
                          <Link href={it.href} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition", itemActive(pathname, it) ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                            <it.icon className="size-3.5 shrink-0" /><span className="truncate">{it.name}</span>
                          </Link>
                          {(it.links.length > 1 || it.showLinks) && itemActive(pathname, it) && (
                            <ul className="ml-4 space-y-0.5 border-l pl-2">
                              {it.links.map((l) => (
                                <li key={l.href}>
                                  <Link href={l.href} className={cn("block truncate rounded px-2 py-1 text-xs", isActive(pathname, l) ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>{l.label}</Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  const current = megas.find((m) => m.id === openId) ?? null;
  return (
    <>
      <div className={cn("space-y-1", collapsed && "flex flex-col items-center")}>
        {megas.map((m) => {
          const active = megaActive(pathname, m);
          const isOpen = openId === m.id;
          return collapsed ? (
            <button
              key={m.id}
              type="button"
              title={m.label}
              aria-label={m.label}
              aria-expanded={isOpen}
              aria-haspopup="true"
              onClick={(e) => toggleOpen(m.id, e.currentTarget)}
              onMouseEnter={(e) => hoverOpen(m.id, e.currentTarget)}
              className={cn("grid size-10 place-items-center rounded-lg transition", active || isOpen ? m.accent : "text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              <m.icon className="size-[18px]" />
            </button>
          ) : (
            <button
              key={m.id}
              type="button"
              aria-expanded={isOpen}
              aria-haspopup="true"
              onClick={(e) => toggleOpen(m.id, e.currentTarget)}
              onMouseEnter={(e) => hoverOpen(m.id, e.currentTarget)}
              className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition", isOpen ? "bg-muted" : "hover:bg-muted", active ? "font-semibold text-foreground" : "text-foreground/80")}
            >
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", m.accent)}><m.icon className="size-4" /></span>
              <span className="flex-1 truncate text-left">{m.label}</span>
              <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", isOpen && "translate-x-0.5 text-foreground")} />
            </button>
          );
        })}
      </div>

      {current && (
        <>
          {/* vùng trong suốt phía sau: bấm ra ngoài là đóng, không che sidebar để vẫn bấm được các mục khác */}
          <button type="button" tabIndex={-1} aria-label="Đóng menu nhóm" className="fixed bottom-0 right-0 top-0 z-40 cursor-default" style={{ left }} onClick={() => setOpen(null)} />
          <div
            role="region"
            aria-label={current.label}
            className="fixed bottom-0 top-0 z-50 flex w-[min(780px,calc(100vw-var(--mega-left)-12px))] flex-col overflow-hidden border-r bg-popover shadow-2xl"
            style={{ left, ["--mega-left" as string]: `${left}px` }}
          >
            <div className="flex items-center gap-3 border-b px-5 py-4">
              <span className={cn("grid size-10 place-items-center rounded-xl", current.accent)}><current.icon className="size-5" /></span>
              <div className="min-w-0">
                <h2 className="truncate font-semibold">{current.label}</h2>
                <p className="truncate text-xs text-muted-foreground">{current.hint}</p>
              </div>
              {current.all && <Link href={current.all.href} className="ml-auto shrink-0 text-xs font-medium text-primary hover:underline">{current.all.label} →</Link>}
              <button type="button" onClick={() => setOpen(null)} aria-label="Đóng" className={cn("rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted", !current.all && "ml-auto")}>Esc</button>
            </div>
            <div className="grid flex-1 content-start gap-1 overflow-y-auto p-3 sm:grid-cols-2">
              {current.items.map((it) => <Card key={it.key} it={it} pathname={pathname} />)}
            </div>
          </div>
        </>
      )}
    </>
  );
}
