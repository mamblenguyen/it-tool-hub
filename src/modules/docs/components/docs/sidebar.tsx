"use client";

import Link from "@/components/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { VersionMenu } from "@/modules/docs/components/docs/version-menu";
import { VERSION_PARAM, buildVersionMenu, isMarked, selectedOption, stateAt, withVersion, type VersionOption } from "@/modules/docs/lib/release-view";
import { compareVersions } from "@/modules/docs/lib/endpoint-diff";
import { cn } from "@/core/utils";
import { foldSubSections, groupBySection } from "@/modules/docs/lib/group-sections";
import { ACCESS_ROLE_ABBR, ACCESS_ROLE_LABEL, endpointAccessTone, parseEndpointAccess, type EndpointAccessRole } from "@/modules/docs/lib/endpoint-access";
import type { NavNode } from "@/modules/docs/services/documents";
import { CHANGE_META, BREAKING_META, type ChangeKind } from "@/modules/docs/lib/endpoint-change";

/** One version of an endpoint as the sidebar needs it (the current one and every archived revision). */
export type NavEndpointState = { revision: number; versionLabel: string | null; changeKind: string; breaking: boolean; current: boolean; summary: string };

export type ApiNavGroup = {
  slug: string;
  title: string;
  /** last update date (dd/mm), shown for modules without versions */
  updated?: string;
  updatedFull?: string;
  endpoints: { slug: string; method: string; path: string; summary: string; deprecated: boolean; updatedAt: string; changeKind: string; breaking: boolean; changedAt: string | null; versionLabel: string | null; states: NavEndpointState[] }[];
};

/** An endpoint as it was in the version being read, plus whether it carries a change mark there. */
type ViewEndpoint = ApiNavGroup["endpoints"][number] & { marked: boolean };
type ViewGroup = Omit<ApiNavGroup, "endpoints"> & { endpoints: ViewEndpoint[]; version?: string };

/** Projects the API onto one version of the docs: older content, endpoints that did not exist yet left out. */
function projectApi(api: ApiNavGroup[], option: VersionOption | null): ViewGroup[] {
  const at = option && !option.latest ? option.label : null;
  return api
    .map((g) => {
      const endpoints: ViewEndpoint[] = [];
      for (const e of g.endpoints) {
        const st = stateAt(e.states.map((s) => ({ ...s, data: s })), at);
        if (!st) continue;
        endpoints.push({ ...e, summary: st.data.summary, changeKind: st.changeKind, breaking: st.breaking, versionLabel: st.versionLabel, marked: isMarked(st, option) });
      }
      const top = endpoints.map((e) => e.versionLabel).filter((l): l is string => !!l).sort(compareVersions).at(-1);
      return { ...g, endpoints, version: top ? (/^\d/.test(top) ? `v${top}` : top) : undefined, hadEndpoints: g.endpoints.length > 0 };
    })
    // a module whose endpoints all came later does not exist in an older version
    .filter((g) => g.endpoints.length > 0 || !g.hadEndpoints);
}

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Mọi trạng thái" },
  { value: "MARKED", label: "Có thay đổi ở bản này" },
  { value: "NEW", label: "Mới" },
  { value: "UPDATED", label: "Cập nhật" },
  { value: "BREAKING", label: "Breaking" },
  { value: "DEPRECATED", label: "Deprecated" },
  { value: "REMOVED", label: "Đã gỡ" },
];

type Counts = { NEW: number; UPDATED: number; breaking: number };

/** What changed in the version being read: new endpoints, updated ones (incl. deprecated / removed) and how many break clients. */
function recentCounts(endpoints: ViewEndpoint[]): Counts {
  const c: Counts = { NEW: 0, UPDATED: 0, breaking: 0 };
  for (const e of endpoints) {
    if (!e.marked) continue;
    if (e.changeKind === "NEW") c.NEW++;
    else c.UPDATED++;
    if (e.breaking) c.breaking++;
  }
  return c;
}

const CHIP = "inline-flex items-center rounded px-1 py-px align-middle font-mono text-[9px] font-semibold leading-tight";
const CHIP_TONE = {
  green: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  purple: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  muted: "bg-muted text-muted-foreground",
} as const;

/** "2 mới · 3 sửa · 1 !" on module and section rows, so changes show before the module is opened. */
function CountChips({ counts, className }: { counts: Counts; className?: string }) {
  if (!counts.NEW && !counts.UPDATED) return null;
  return (
    <span className={cn("inline-flex gap-0.5 align-middle", className)} title={`Ở phiên bản đang xem: ${counts.NEW} mới, ${counts.UPDATED} cập nhật${counts.breaking ? `, ${counts.breaking} breaking` : ""}`}>
      {counts.NEW > 0 && <span className={cn(CHIP, CHIP_TONE.green)}>{counts.NEW} mới</span>}
      {counts.UPDATED > 0 && <span className={cn(CHIP, CHIP_TONE.blue)}>{counts.UPDATED} sửa</span>}
      {counts.breaking > 0 && <span className={cn(CHIP, CHIP_TONE.red)}>{counts.breaking} !</span>}
    </span>
  );
}

/** "MỚI v1.3.0", "SỬA v1.4.0 !", "CŨ", "GỠ" on an endpoint row. */
function StatusChip({ kind, breaking, version }: { kind: Exclude<ChangeKind, "INITIAL">; breaking: boolean; version: string | null }) {
  const meta = CHANGE_META[kind];
  const v = version ? (/^\d/.test(version) ? `v${version}` : version) : null;
  return (
    <>
      <span className={cn(CHIP, CHIP_TONE[meta.tone])} title={`${meta.hint}${v ? ` (${v})` : ""}`}>
        {meta.short}
        {v && <span className="ml-1 font-normal opacity-80">{v}</span>}
      </span>
      {breaking && kind !== "REMOVED" && <span className={cn(CHIP, CHIP_TONE.red)} title={BREAKING_META.hint}>! breaking</span>}
    </>
  );
}

function matchesStatus(e: ViewEndpoint, status: string): boolean {
  if (!status) return true;
  if (status === "MARKED") return e.marked;
  if (status === "BREAKING") return e.breaking && e.changeKind !== "INITIAL";
  if (status === "DEPRECATED") return e.changeKind === "DEPRECATED" || e.deprecated;
  return e.changeKind === status;
}

const DRAFT_LABEL: Record<string, string> = { DRAFT: "nháp", IN_REVIEW: "chờ duyệt", CHANGES_REQUESTED: "cần sửa", APPROVED: "đã duyệt" };

const METHOD_COLOR: Record<string, string> = {
  GET: "text-emerald-600 dark:text-emerald-400",
  POST: "text-blue-600 dark:text-blue-400",
  PUT: "text-amber-600 dark:text-amber-400",
  PATCH: "text-amber-600 dark:text-amber-400",
  DELETE: "text-red-600 dark:text-red-400",
};

function containsPath(node: NavNode, spaceSlug: string, pathname: string): boolean {
  if (node.type === "doc") return pathname === `/docs/${spaceSlug}/${node.slug}`;
  return node.children.some((c) => containsPath(c, spaceSlug, pathname));
}

function Node({ node, spaceSlug, pathname, depth }: { node: NavNode; spaceSlug: string; pathname: string; depth: number }) {
  const active = containsPath(node, spaceSlug, pathname);
  const [open, setOpen] = useState(true);
  if (node.type === "doc") {
    const href = `/docs/${spaceSlug}/${node.slug}`;
    return (
      <Link
        href={href}
        aria-current={pathname === href ? "page" : undefined}
        className={cn("block rounded-md px-2 py-1.5 text-sm hover:bg-muted", pathname === href ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}
        style={{ marginLeft: depth * 12 }}
      >
        {node.title}
        {node.status !== "PUBLISHED" && <span className="ml-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">{DRAFT_LABEL[node.status] ?? node.status}</span>}
      </Link>
    );
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={open || active}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-foreground hover:bg-muted"
        style={{ marginLeft: depth * 12 }}
      >
        <ChevronRight className={cn("size-3.5 transition-transform", (open || active) && "rotate-90")} />
        {node.title}
      </button>
      {(open || active) && (
        <div className="mt-0.5 space-y-0.5">
          {node.children.map((c) => (
            <Node key={c.id} node={c} spaceSlug={spaceSlug} pathname={pathname} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One module row: link to the module page plus a chevron that unfolds its endpoints (Section > Module > Endpoint). */
function GroupLink({ href, group, label, pathname, indent, forceOpen = false, option }: { href: string; group: ViewGroup; label: string; pathname: string; indent?: boolean; forceOpen?: boolean; option: VersionOption | null }) {
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  const expanded = forceOpen || (open ?? pathname.startsWith(href));
  const counts = recentCounts(group.endpoints);
  return (
    <div className={cn(indent && "ml-3 border-l pl-3")}>
      <div className={cn("flex items-center rounded-md hover:bg-muted", pathname === href ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}>
        <Link href={withVersion(href, option)} aria-current={pathname === href ? "page" : undefined} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
          <span className="w-11 shrink-0 truncate font-mono text-[10px] tabular-nums text-muted-foreground" title={group.version ? `Phiên bản mới nhất của module ở bản đang xem: ${group.version}` : group.updatedFull}>{group.version ?? group.updated ?? ""}</span>
          <span className="min-w-0 flex-1">
            {label}
            <CountChips counts={counts} className="ml-1.5" />
          </span>
          <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground" title={`${group.endpoints.length} endpoint`}>{group.endpoints.length}</span>
        </Link>
        {group.endpoints.length > 0 && (
          <button type="button" aria-expanded={expanded} aria-label={`${expanded ? "Thu gọn" : "Mở"} danh sách endpoint của ${label}`} onClick={() => setOpen(!expanded)} className="shrink-0 cursor-pointer px-1.5 py-1.5 text-muted-foreground hover:text-foreground">
            <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
          </button>
        )}
      </div>
      {expanded && (
        <ul className="mb-1 ml-2 mt-0.5 space-y-0.5 border-l pl-2">
          {group.endpoints.map((e) => {
            const access = parseEndpointAccess(e.summary);
            const shown = e.marked && e.changeKind !== "INITIAL" ? (e.changeKind as Exclude<ChangeKind, "INITIAL">) : null;
            const active = pathname === `${href}/${e.slug}`;
            return (
              <li key={e.slug}>
                {/* One fixed-height line: method, who can call it (as 2-letter chips, not full words), the title (truncates, never wraps), then the change mark at the far right. */}
                <Link
                  href={withVersion(`${href}/${e.slug}`, option)}
                  aria-current={active ? "page" : undefined}
                  title={`${e.method} ${e.path} — ${access.title}${access.roles.length ? ` (${access.roles.map((r) => ACCESS_ROLE_LABEL[r]).join(", ")})` : ""}`}
                  className={cn("flex h-6 items-center gap-1.5 rounded px-1.5 text-xs hover:bg-muted hover:text-foreground", active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}
                >
                  <span className={cn("w-8 shrink-0 text-[10px] font-semibold", METHOD_COLOR[e.method])}>{e.method}</span>
                  {access.roles.length > 0 && (
                    <span className="flex shrink-0 gap-0.5">
                      {access.roles.slice(0, 2).map((role) => (
                        <span key={role} className={cn("grid size-4 shrink-0 place-items-center rounded font-mono text-[8px] font-bold leading-none", CHIP_TONE[endpointAccessTone(role)])}>{ACCESS_ROLE_ABBR[role]}</span>
                      ))}
                    </span>
                  )}
                  <span className={cn("min-w-0 flex-1 truncate", (e.deprecated || e.changeKind === "REMOVED") && "line-through")}>{access.title}</span>
                  {shown && <StatusChip kind={shown} breaking={e.breaking} version={e.versionLabel} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** API groups, with "Section · Name" groups folded into one collapsible section per section name. */
function ApiSections({ spaceSlug, apiVersion, api, pathname, filtering = false, option }: { spaceSlug: string; apiVersion: string; api: ViewGroup[]; pathname: string; filtering?: boolean; option: VersionOption | null }) {
  const entries = groupBySection(api);
  const sections = entries.filter((e) => e.kind === "section");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const base = (slug: string) => `/docs/${spaceSlug}/api/${apiVersion}/${slug}`;
  const isActive = (e: { items: { slug: string }[] }) => e.items.some((g) => pathname.startsWith(base(g.slug)));
  const allOpen = sections.length > 0 && sections.every((e) => open[e.name] ?? isActive(e));

  return (
    <div className="space-y-0.5">
      {sections.length > 1 && (
        <button type="button" onClick={() => setOpen(Object.fromEntries(sections.map((e) => [e.name, !allOpen])))} className="mb-1 px-2 text-xs text-primary hover:underline">
          {allOpen ? "Thu gọn tất cả" : "Mở tất cả"}
        </button>
      )}
      {entries.map((e) => {
        if (e.kind === "flat") return <GroupLink key={e.item.slug} href={base(e.item.slug)} group={e.item} label={e.item.label} pathname={pathname} forceOpen={filtering} option={option} />;
        const expanded = filtering || (open[e.name] ?? isActive(e));
        const total = e.items.reduce((n, g) => n + g.endpoints.length, 0);
        return (
          <div key={e.name}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen((o) => ({ ...o, [e.name]: !expanded }))}
              className="flex w-full cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-left font-medium text-foreground hover:bg-muted"
            >
              <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", expanded && "rotate-90")} />
              <span className="flex-1">{e.name}<CountChips counts={recentCounts(e.items.flatMap((g) => g.endpoints))} className="ml-1.5" /></span>
              <span className="rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground">{total}</span>
            </button>
            {expanded && (
              <div className="mt-0.5 space-y-0.5">
                {foldSubSections(e.items).map((sub) => {
                  if (sub.kind === "flat") return <GroupLink key={sub.item.slug} href={base(sub.item.slug)} group={sub.item} label={sub.item.label} pathname={pathname} indent forceOpen={filtering} option={option} />;
                  const key = `${e.name}/${sub.name}`;
                  const subActive = sub.items.some((g) => pathname.startsWith(base(g.slug)));
                  const subOpen = filtering || (open[key] ?? subActive);
                  return (
                    <div key={key} className="ml-3 border-l pl-1">
                      <button
                        type="button"
                        aria-expanded={subOpen}
                        onClick={() => setOpen((o) => ({ ...o, [key]: !subOpen }))}
                        className="flex w-full cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-left text-foreground hover:bg-muted"
                      >
                        <ChevronRight className={cn("size-3 shrink-0 transition-transform", subOpen && "rotate-90")} />
                        <span className="flex-1">{sub.name}<CountChips counts={recentCounts(sub.items.flatMap((g) => g.endpoints))} className="ml-1.5" /></span>
                        <span className="rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground">{sub.items.reduce((n, g) => n + g.endpoints.length, 0)}</span>
                      </button>
                      {subOpen && <div className="mt-0.5 space-y-0.5">{sub.items.map((g) => <GroupLink key={g.slug} href={base(g.slug)} group={g} label={g.subLabel} pathname={pathname} indent forceOpen={filtering} option={option} />)}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Sidebar({ spaceSlug, tree, api, apiVersion, showApiVersion = true }: { spaceSlug: string; tree: NavNode[]; api: ApiNavGroup[]; apiVersion?: string; showApiVersion?: boolean }) {
  const pathname = usePathname();
  const versionParam = useSearchParams().get(VERSION_PARAM);
  const menu = useMemo(() => buildVersionMenu(api.flatMap((g) => g.endpoints.flatMap((e) => e.states.map((s) => s.versionLabel)))), [api]);
  const option = selectedOption(menu, versionParam);
  const viewApi = useMemo(() => projectApi(api, option), [api, option]);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("");
  const [role, setRole] = useState("");
  const [updatedDate, setUpdatedDate] = useState("");
  const [status, setStatus] = useState("");
  const filtering = Boolean(query || method || role || updatedDate || status);
  const methods = useMemo(() => Array.from(new Set(viewApi.flatMap((g) => g.endpoints.map((e) => e.method)))).sort(), [viewApi]);
  const accessRoles = useMemo(() => Array.from(new Set(viewApi.flatMap((g) => g.endpoints.flatMap((e) => parseEndpointAccess(e.summary).roles)))), [viewApi]);
  const filteredApi = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    const dateInVietnam = (value: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
    return viewApi
      .map((group) => ({
        ...group,
        endpoints: group.endpoints.filter((endpoint) => {
          const access = parseEndpointAccess(endpoint.summary);
          const matchesText = !needle || `${access.title} ${endpoint.path} ${group.title}`.toLocaleLowerCase("vi").includes(needle);
          return matchesText
            && (!method || endpoint.method === method)
            && (!role || access.roles.includes(role as EndpointAccessRole))
            && (!updatedDate || dateInVietnam(endpoint.changedAt ?? endpoint.updatedAt) === updatedDate)
            && matchesStatus(endpoint, status);
        }),
      }))
      .filter((group) => !filtering || group.endpoints.length > 0);
  }, [viewApi, filtering, method, query, role, updatedDate, status]);
  const resultCount = filteredApi.reduce((total, group) => total + group.endpoints.length, 0);
  const resetFilters = () => { setQuery(""); setMethod(""); setRole(""); setUpdatedDate(""); setStatus(""); };

  return (
    <nav aria-label="Điều hướng tài liệu" className="space-y-6 text-sm">
      {api.length > 0 && apiVersion && menu.length > 0 && <VersionMenu options={menu} selected={option} pathname={pathname} />}
      {api.length > 0 && apiVersion && (
        <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm endpoint, đường dẫn…" className="h-8 w-full rounded-md border bg-background pl-7 pr-7 text-xs outline-none focus:ring-2 focus:ring-ring" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="Xóa từ khóa" className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <select aria-label="Lọc theo phương thức" value={method} onChange={(event) => setMethod(event.target.value)} className="h-7 min-w-0 rounded-md border bg-background px-1.5 text-[11px]">
              <option value="">Mọi phương thức</option>
              {methods.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select aria-label="Lọc theo quyền" value={role} onChange={(event) => setRole(event.target.value)} className="h-7 min-w-0 rounded-md border bg-background px-1.5 text-[11px]">
              <option value="">Mọi quyền</option>
              {accessRoles.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select aria-label="Lọc theo trạng thái thay đổi" value={status} onChange={(event) => setStatus(event.target.value)} className="h-7 min-w-0 rounded-md border bg-background px-1.5 text-[11px]">
              {STATUS_FILTERS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <input aria-label="Lọc theo ngày cập nhật" title="Ngày cập nhật" type="date" value={updatedDate} onChange={(event) => setUpdatedDate(event.target.value)} className="h-7 min-w-0 rounded-md border bg-background px-1.5 text-[11px]" />
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>{resultCount} endpoint</span>
            {filtering && <button type="button" onClick={resetFilters} className="text-primary hover:underline">Xóa bộ lọc</button>}
          </div>
        </div>
      )}
      <div className="space-y-0.5">
        {tree.map((n) => (
          <Node key={n.id} node={n} spaceSlug={spaceSlug} pathname={pathname} depth={0} />
        ))}
      </div>
      {api.length > 0 && apiVersion && (
        <div className="space-y-1">
          <Link href={withVersion(`/docs/${spaceSlug}/api/${apiVersion}`, option)} className="block px-2 text-xs font-semibold uppercase tracking-wide">
            API Reference{showApiVersion && ` · ${apiVersion}`}
          </Link>
          <Link href={`/docs/${spaceSlug}/api/${apiVersion}/changelog`} className={cn("flex items-center gap-1.5 rounded-md px-2 py-1.5 hover:bg-muted", pathname.endsWith("/changelog") ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}>
            Changelog
            <CountChips counts={recentCounts(viewApi.flatMap((g) => g.endpoints))} />
          </Link>
          <ApiSections spaceSlug={spaceSlug} apiVersion={apiVersion} api={filteredApi} pathname={pathname} filtering={filtering} option={option} />
          {filtering && filteredApi.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">Không tìm thấy endpoint phù hợp.</p>}
          <Link href={`/docs/${spaceSlug}/api/${apiVersion}/errors`} className={cn("block rounded-md px-2 py-1.5 hover:bg-muted", pathname.endsWith("/errors") ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}>
            Error catalog
          </Link>
        </div>
      )}
    </nav>
  );
}

export { METHOD_COLOR };
