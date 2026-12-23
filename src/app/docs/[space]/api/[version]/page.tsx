import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ChevronRight, Download, History } from "lucide-react";
import { ChangeBadges } from "@/modules/docs/components/docs/change-badge";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getApiOutline, getReleaseLabels, getSpaceServers, resolveApiVersion } from "@/modules/docs/services/api-reference";
import { VERSION_PARAM, buildVersionMenu, isMarked, selectedOption, stateAt, withVersion } from "@/modules/docs/lib/release-view";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";
import { Badge, Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { METHODS, buildEndpointWhere, isFiltering, parseEndpointFilter } from "@/modules/docs/lib/endpoint-filter";
import { formatDate } from "@/core/utils";
import { displayGroupTitle, groupBySection } from "@/modules/docs/lib/group-sections";
import { endpointAccessTone, parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";

type Props = { params: Promise<{ space: string; version: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space, version } = await params;
  return { title: `API Reference ${version}`, alternates: { canonical: `/docs/${space}/api/${version}` } };
}

export default async function ApiVersionPage({ params, searchParams }: Props) {
  const { space: spaceSlug, version } = await params;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const { versions, current } = await resolveApiVersion(space.id, version);
  if (!current) notFound();
  const sp = await searchParams;
  const filter = parseEndpointFilter(sp);
  const filtering = isFiltering(filter);
  const [allGroups, servers, labels] = await Promise.all([getApiOutline(current.id, isMember), getSpaceServers(space.id), getReleaseLabels(current.id)]);
  // The version being read (sidebar version menu): endpoints as they were then, later ones left out.
  const menu = buildVersionMenu(labels);
  const option = selectedOption(menu, typeof sp[VERSION_PARAM] === "string" ? sp[VERSION_PARAM] : null);
  const at = option && !option.latest ? option.label : null;
  type OutlineEndpoint = (typeof allGroups)[number]["endpoints"][number];
  const asOf = (e: OutlineEndpoint) => {
    const st = stateAt(
      [
        ...e.revisions.map((r) => ({ revision: r.revision, versionLabel: r.versionLabel, changeKind: r.changeKind, breaking: r.breaking, current: false, data: (r.snapshot as { summary?: string } | null)?.summary ?? e.summary })),
        { revision: e.revision, versionLabel: e.versionLabel, changeKind: e.changeKind, breaking: e.breaking, current: true, data: e.summary },
      ],
      at,
    );
    return st && { ...e, summary: st.data, changeKind: st.changeKind, breaking: st.breaking, marked: isMarked(st, option) };
  };
  const filtered = filtering ? await getApiOutline(current.id, isMember, buildEndpointWhere(filter), filter.group || undefined) : allGroups;
  // While filtering, groups without a match are hidden; unfiltered, empty groups stay visible.
  const groups = filtering ? filtered.filter((g) => g.endpoints.length > 0) : allGroups;
  // Everything below (lists AND counts) shows the API as it is in the version being read.
  // In an older version, endpoints added later are left out, and so are modules made only of them.
  const viewGroups = groups
    .map((g) => ({ ...g, endpoints: g.endpoints.map(asOf).filter((e) => e !== null), hadEndpoints: g.endpoints.length > 0 }))
    .filter((g) => !at || g.endpoints.length > 0 || !g.hadEndpoints);
  type ViewEndpoint = (typeof viewGroups)[number]["endpoints"][number];
  const counts = (eps: ViewEndpoint[]) => {
    const changed = eps.filter((e) => e.marked && e.changeKind !== "INITIAL");
    return { NEW: changed.filter((e) => e.changeKind === "NEW").length, UPDATED: changed.filter((e) => e.changeKind !== "NEW").length, breaking: changed.filter((e) => e.breaking).length };
  };
  const all = viewGroups.flatMap((g) => g.endpoints);
  const total = counts(all);
  const matched = all.length;
  const base = `/docs/${space.slug}/api`;
  const vName = (l: string) => (/^\d/.test(l) ? `v${l}` : l);

  const entries = groupBySection(viewGroups);
  const groupBlock = (g: (typeof viewGroups)[number], title: string) => (
    <section key={g.id}>
      <h2 className="text-xl font-semibold"><Link href={withVersion(`${base}/${current.label}/${g.slug}`, option)} className="hover:underline">{title}</Link></h2>
      {g.description && <p className="text-sm text-muted-foreground">{g.description}</p>}
      <ul className="mt-2 divide-y rounded-lg border">
        {g.endpoints.map((e) => {
          const access = parseEndpointAccess(e.summary);
          return (
            <li key={e.id}>
              <Link href={withVersion(`${base}/${current.label}/${g.slug}/${e.slug}`, option)} className="flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-muted sm:flex-nowrap">
                <MethodBadge method={e.method} />
                <code className="font-mono text-sm">{e.path}</code>
                {access.roles.map((role) => <Badge key={role} tone={endpointAccessTone(role)} className="font-mono text-[10px]">{role}</Badge>)}
                <span className="min-w-0 truncate text-sm text-muted-foreground">{access.title}</span>
                <span className="ml-auto hidden whitespace-nowrap text-xs text-muted-foreground md:inline">{formatDate(filter.dateField === "createdAt" ? e.createdAt : e.updatedAt)}</span>
                {e.marked && <ChangeBadges kind={e.changeKind} breaking={e.breaking} />}
                {e.deprecated && e.changeKind !== "DEPRECATED" && <Badge tone="amber">Deprecated</Badge>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="max-w-4xl">
      <Breadcrumbs items={[{ label: space.title, href: `/docs/${space.slug}` }, { label: "API Reference", href: "" }, ...(versions.length > 1 ? [{ label: current.label, href: "" }] : [])]} />

      {option && !option.latest && (
        <div role="note" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <History className="size-4 shrink-0 text-amber-600" />
          <span>Bạn đang xem <strong>{option.title}</strong> (<span className="font-mono">{vName(option.label)}</span>), không phải bản mới nhất.</span>
          <Link href={`${base}/${current.label}`} className="ml-auto font-medium text-primary hover:underline">Xem bản mới nhất ({vName(menu[0].label)}) →</Link>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {/* The API set label ("v1") only appears when a project has several API sets, so it is not mistaken for "Version 1". */}
        <h1 className="text-3xl font-bold tracking-tight">{current.title ?? (versions.length > 1 ? `API Reference ${current.label}` : "API Reference")}</h1>
        {option && (
          <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-sm" title="Phiên bản tài liệu đang xem (đổi ở dropdown đầu sidebar)">
            <span className="font-medium">{option.title}</span>
            <span className="font-mono text-muted-foreground">{vName(option.label)}</span>
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {matched} endpoint · {viewGroups.length} module
        {(total.NEW > 0 || total.UPDATED > 0) && option && (
          <>
            {" · "}Thay đổi ở {option.latest ? `Version ${option.major}` : option.title}: <strong className="text-foreground">{total.NEW}</strong> mới · <strong className="text-foreground">{total.UPDATED}</strong> cập nhật
            {total.breaking > 0 && <span className="font-medium text-red-700 dark:text-red-300"> · {total.breaking} breaking</span>}
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        {versions.length > 1 && (
          <>
            <span className="text-muted-foreground">Bộ API:</span>
            {versions.map((v) => (
              <Link key={v.id} href={`${base}/${v.label}`} className={`rounded-md border px-2 py-0.5 ${v.id === current.id ? "bg-accent font-medium" : "hover:bg-muted"}`}>
                {v.label}{v.deprecated && " (deprecated)"}
              </Link>
            ))}
          </>
        )}
        <span className="ml-auto flex gap-2">
          <Link className="inline-flex items-center gap-1 text-primary hover:underline" href={`${base}/${current.label}/changelog`}><History className="size-3.5" /> Changelog</Link>
          <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`/api/v1/spaces/${space.slug}/openapi?version=${current.label}&format=json`}><Download className="size-3.5" /> OpenAPI JSON</a>
          <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`/api/v1/spaces/${space.slug}/openapi?version=${current.label}&format=yaml`}><Download className="size-3.5" /> YAML</a>
        </span>
      </div>

      {current.deprecated && <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Phiên bản này đã deprecated. Hãy chuyển sang phiên bản mới hơn.</p>}

      {servers.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Base URL</h2>
          <ul className="mt-2 space-y-1">
            {servers.map((s) => <li key={s.id}><code className="rounded bg-muted px-1.5 py-0.5 text-sm">{s.url}</code> {s.description && <span className="text-sm text-muted-foreground">{s.description}</span>}</li>)}
          </ul>
        </section>
      )}

      {allGroups.length > 0 && (
        <form method="get" className="mt-8 grid gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2"><Label>Tìm theo tên / đường dẫn</Label><Input name="q" defaultValue={filter.q} placeholder="Đăng nhập, /auth/login…" /></div>
          <div><Label>Method</Label>
            <Select name="method" defaultValue={filter.method}><option value="">Tất cả</option>{METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</Select></div>
          <div><Label>Trạng thái</Label>
            <Select name="status" defaultValue={filter.status === "deprecated" || filter.status === "active" ? filter.status : ""}>
              <option value="">Tất cả</option><option value="active">Đang dùng</option><option value="deprecated">Deprecated</option>
            </Select></div>
          <div><Label>Nhóm</Label>
            <Select name="group" defaultValue={filter.group}><option value="">Tất cả nhóm</option>{allGroups.map((g) => <option key={g.id} value={g.id}>{displayGroupTitle(g.title)}</option>)}</Select></div>
          <div><Label>Theo ngày</Label>
            <Select name="dateField" defaultValue={filter.dateField}><option value="updatedAt">Ngày cập nhật</option><option value="createdAt">Ngày tạo</option></Select></div>
          <div><Label>Từ ngày</Label><Input name="from" type="date" defaultValue={filter.from} /></div>
          <div><Label>Đến ngày</Label><Input name="to" type="date" defaultValue={filter.to} /></div>
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit" size="sm">Lọc</Button>
            {filtering && <Button asChild size="sm" variant="outline"><Link href={base + "/" + current.label}>Xóa bộ lọc</Link></Button>}
            {filtering && <span className="text-sm text-muted-foreground">{matched} endpoint khớp</span>}
          </div>
        </form>
      )}

      <div className="mt-8 space-y-4">
        {entries.map((e) =>
          e.kind === "flat" ? (
            groupBlock(e.item, e.item.label)
          ) : (
            <details key={e.name} open={filtering || entries.length === 1} className="group rounded-xl border bg-card shadow-xs">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
                <span className="text-lg">{e.name}</span>
                <SectionChips c={counts(e.items.flatMap((g) => g.endpoints))} />
                <span className="ml-auto text-xs font-normal text-muted-foreground">
                  {e.items.length} nhóm · {e.items.reduce((n, g) => n + g.endpoints.length, 0)} endpoint
                </span>
              </summary>
              <div className="space-y-8 border-t px-4 py-5">
                {e.items.map((g) => groupBlock(g, g.label))}
              </div>
            </details>
          ),
        )}
        {viewGroups.length === 0 && <p className="text-muted-foreground">{filtering ? "Không có endpoint nào khớp bộ lọc." : "Chưa có endpoint nào được xuất bản."}</p>}
      </div>
    </div>
  );
}

/** "4 mới · 27 sửa · 11 !" next to a section title, same chips as the sidebar. */
function SectionChips({ c }: { c: { NEW: number; UPDATED: number; breaking: number } }) {
  if (!c.NEW && !c.UPDATED) return null;
  const chip = "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold";
  return (
    <span className="flex gap-1">
      {c.NEW > 0 && <span className={`${chip} bg-emerald-500/15 text-emerald-700 dark:text-emerald-300`}>{c.NEW} mới</span>}
      {c.UPDATED > 0 && <span className={`${chip} bg-blue-500/15 text-blue-700 dark:text-blue-300`}>{c.UPDATED} sửa</span>}
      {c.breaking > 0 && <span className={`${chip} bg-red-500/15 text-red-700 dark:text-red-300`}>{c.breaking} !</span>}
    </span>
  );
}
