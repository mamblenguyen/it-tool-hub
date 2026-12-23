import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { History } from "lucide-react";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getGroupDetail, getReleaseLabels, resolveApiVersion } from "@/modules/docs/services/api-reference";
import { projectEndpoint } from "@/modules/docs/components/docs/endpoint-view";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";
import { ChangeBadges } from "@/modules/docs/components/docs/change-badge";
import { Badge } from "@/components/ui/form";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";
import { ChangeLegend } from "@/modules/docs/components/docs/change-badge";
import { displayGroupTitle } from "@/modules/docs/lib/group-sections";
import { endpointAccessTone, parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";
import { versionName } from "@/modules/docs/lib/changelog";
import { compareVersions } from "@/modules/docs/lib/endpoint-diff";
import { VERSION_PARAM, buildVersionMenu, selectedOption, withVersion } from "@/modules/docs/lib/release-view";

type Props = { params: Promise<{ space: string; version: string; group: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space: spaceSlug, version, group } = await params;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const { current } = await resolveApiVersion(space.id, version);
  const g = current && (await getGroupDetail(current.id, group, isMember));
  if (!g) return { title: "Không tìm thấy" };
  const groupTitle = displayGroupTitle(g.title);
  return {
    title: `${groupTitle} · API ${version}`,
    description: g.description ?? `Danh sách endpoint của nhóm ${groupTitle}`,
    alternates: { canonical: `/docs/${space.slug}/api/${version}/${g.slug}` },
  };
}

/**
 * Index of one module: a short list of its endpoints, each linking to its OWN page. Kept deliberately light
 * (no code samples, no "Try it") so opening a module to find one endpoint is fast — the heavy content lives
 * on the endpoint's own page instead of being rendered for every endpoint at once.
 */
export default async function GroupPage({ params, searchParams }: Props) {
  const { space: spaceSlug, version, group } = await params;
  const sp = await searchParams;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const { current } = await resolveApiVersion(space.id, version);
  if (!current) notFound();
  const [g, labels] = await Promise.all([getGroupDetail(current.id, group, isMember), getReleaseLabels(current.id)]);
  if (!g) notFound();
  const groupTitle = displayGroupTitle(g.title);

  // Which version of the docs is being read (version menu in the sidebar, ?v=…), like the Next.js docs.
  const menu = buildVersionMenu(labels);
  const option = selectedOption(menu, typeof sp[VERSION_PARAM] === "string" ? sp[VERSION_PARAM] : null);
  const at = option && !option.latest ? option.label : null;
  const pageHref = `/docs/${space.slug}/api/${current.label}/${g.slug}`;

  // Every endpoint as it was in that version; endpoints added later are left out.
  const shown = g.endpoints
    .map((e) => projectEndpoint(e, at, option, (label, cur) => (cur ? `${pageHref}/${e.slug}` : `${pageHref}/${e.slug}?${VERSION_PARAM}=${encodeURIComponent(label)}`)))
    .filter((x) => x !== null);

  const marked = shown.filter((x) => x.marked && x.endpoint.changeKind !== "INITIAL");
  const markedNew = marked.filter((x) => x.endpoint.changeKind === "NEW").length;
  const markedBreaking = marked.filter((x) => x.endpoint.breaking).length;
  const moduleVersion = shown.map((x) => x.endpoint.versionLabel).filter((l): l is string => !!l).sort(compareVersions).at(-1);
  const changelogHref = `/docs/${space.slug}/api/${current.label}/changelog?module=${encodeURIComponent(g.slug)}`;

  return (
    <div>
      <Breadcrumbs items={[{ label: space.title, href: `/docs/${space.slug}` }, { label: `API ${current.label}`, href: withVersion(`/docs/${space.slug}/api/${current.label}`, option) }, { label: groupTitle, href: "" }]} />
      {option && !option.latest && (
        <div role="note" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <History className="size-4 shrink-0 text-amber-600" />
          <span>
            Bạn đang xem <strong>{option.title}</strong> (<span className="font-mono">{versionName(option.label)}</span>), không phải bản mới nhất.
          </span>
          <Link href={pageHref} className="ml-auto font-medium text-primary hover:underline">Xem bản mới nhất ({versionName(menu[0].label)}) →</Link>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{groupTitle}</h1>
        {moduleVersion && <span className="rounded-md border px-2 py-0.5 font-mono text-sm text-muted-foreground" title="Phiên bản mới nhất của module trong bản đang xem">{versionName(moduleVersion)}</span>}
      </div>
      {g.description && <p className="mt-2 text-muted-foreground">{g.description}</p>}

      {marked.length > 0 && option && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <span>
            Thay đổi ở {option.title === "Latest" ? `Version ${option.major}` : option.title}: <strong>{markedNew}</strong> mới · <strong>{marked.length - markedNew}</strong> cập nhật
            {markedBreaking > 0 && <span className="font-medium text-red-700 dark:text-red-300"> · {markedBreaking} breaking</span>}
          </span>
          <Link href={changelogHref} className="ml-auto text-primary hover:underline">Xem changelog của module →</Link>
          <details className="w-full text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Ý nghĩa các nhãn</summary>
            <ChangeLegend className="mt-2" />
          </details>
        </div>
      )}

      <ul className="mt-6 divide-y rounded-lg border">
        {shown.map(({ endpoint: e, marked: m }) => {
          const access = parseEndpointAccess(e.summary);
          const removed = e.changeKind === "REMOVED";
          return (
            <li key={e.id}>
              <Link href={withVersion(`${pageHref}/${e.slug}`, option)} className="flex flex-wrap items-center gap-2 px-3 py-2.5 hover:bg-muted sm:flex-nowrap">
                <MethodBadge method={e.method} />
                <code className={`font-mono text-sm ${removed ? "line-through decoration-red-500/70" : ""}`}>{e.path}</code>
                {access.roles.map((role) => <Badge key={role} tone={endpointAccessTone(role)} className="font-mono text-[10px]">{role}</Badge>)}
                <span className={`min-w-0 truncate text-sm text-muted-foreground ${removed || e.deprecated ? "line-through" : ""}`}>{access.title}</span>
                <span className="ml-auto flex items-center gap-1.5">
                  {m && <ChangeBadges kind={e.changeKind} breaking={e.breaking} changedAt={e.changedAt} />}
                  {e.deprecated && e.changeKind !== "DEPRECATED" && <Badge tone="amber">Deprecated</Badge>}
                </span>
              </Link>
            </li>
          );
        })}
        {shown.length === 0 && <li className="p-4 text-muted-foreground">{g.endpoints.length ? "Module này chưa có ở phiên bản đang xem." : "Nhóm này chưa có endpoint."}</li>}
      </ul>
    </div>
  );
}
