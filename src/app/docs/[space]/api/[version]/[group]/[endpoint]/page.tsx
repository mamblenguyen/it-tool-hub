import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getGroupDetail, getReleaseLabels, getSpaceServers, resolveApiVersion } from "@/modules/docs/services/api-reference";
import { EndpointView, projectEndpoint } from "@/modules/docs/components/docs/endpoint-view";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";
import { displayGroupTitle } from "@/modules/docs/lib/group-sections";
import { parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";
import { versionName } from "@/modules/docs/lib/changelog";
import { VERSION_PARAM, buildVersionMenu, selectedOption, withVersion } from "@/modules/docs/lib/release-view";

type Props = { params: Promise<{ space: string; version: string; group: string; endpoint: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load(params: Props["params"]) {
  const { space: spaceSlug, version, group, endpoint } = await params;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const { current } = await resolveApiVersion(space.id, version);
  const g = current && (await getGroupDetail(current.id, group, isMember));
  const idx = g?.endpoints.findIndex((e) => e.slug === endpoint) ?? -1;
  if (!current || !g || idx === -1) return null;
  return { space, current, g, idx };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await load(params);
  if (!loaded) return { title: "Không tìm thấy" };
  const { space, current, g, idx } = loaded;
  const e = g.endpoints[idx];
  const access = parseEndpointAccess(e.summary);
  const groupTitle = displayGroupTitle(g.title);
  return {
    title: `${access.title} · ${groupTitle} · API ${current.label}`,
    description: e.description ?? `${e.method} ${e.path}`,
    alternates: { canonical: `/docs/${space.slug}/api/${current.label}/${g.slug}/${e.slug}` },
  };
}

/** One endpoint, on its own page, so finding and sharing a single endpoint doesn't mean loading the whole module. */
export default async function EndpointPage({ params, searchParams }: Props) {
  const loaded = await load(params);
  if (!loaded) notFound();
  const { space, current, g, idx } = loaded;
  const sp = await searchParams;
  const servers = await getSpaceServers(space.id);
  const groupTitle = displayGroupTitle(g.title);
  const pageHref = `/docs/${space.slug}/api/${current.label}/${g.slug}`;
  const endpointHref = `${pageHref}/${g.endpoints[idx].slug}`;

  // Which version of the docs is being read (version menu in the sidebar, ?v=…), like the Next.js docs.
  const labels = await getReleaseLabels(current.id);
  const menu = buildVersionMenu(labels);
  const option = selectedOption(menu, typeof sp[VERSION_PARAM] === "string" ? sp[VERSION_PARAM] : null);
  const at = option && !option.latest ? option.label : null;

  const projected = projectEndpoint(g.endpoints[idx], at, option, (label, cur) => (cur ? endpointHref : `${endpointHref}?${VERSION_PARAM}=${encodeURIComponent(label)}`));
  if (!projected) notFound(); // endpoint did not exist yet as of the version being read
  const { endpoint, marked, archived, versions } = projected;
  const access = parseEndpointAccess(endpoint.summary);

  const prev = idx > 0 ? g.endpoints[idx - 1] : null;
  const next = idx < g.endpoints.length - 1 ? g.endpoints[idx + 1] : null;
  const navLabel = (e: typeof g.endpoints[number]) => parseEndpointAccess(e.summary).title;

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: space.title, href: `/docs/${space.slug}` },
          { label: `API ${current.label}`, href: withVersion(`/docs/${space.slug}/api/${current.label}`, option) },
          { label: groupTitle, href: withVersion(pageHref, option) },
          { label: access.title, href: "" },
        ]}
      />
      {option && !option.latest && (
        <div role="note" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <History className="size-4 shrink-0 text-amber-600" />
          <span>
            Bạn đang xem <strong>{option.title}</strong> (<span className="font-mono">{versionName(option.label)}</span>), không phải bản mới nhất.
          </span>
          <Link href={endpointHref} className="ml-auto font-medium text-primary hover:underline">Xem bản mới nhất ({versionName(menu[0].label)}) →</Link>
        </div>
      )}

      <EndpointView endpoint={endpoint} servers={servers} archived={archived} marked={marked} versions={versions} />

      {(prev || next) && (
        <nav aria-label="Endpoint trước/sau" className="mt-8 grid grid-cols-2 gap-3 border-t pt-6 text-sm">
          {prev ? (
            <Link href={withVersion(`${pageHref}/${prev.slug}`, option)} className="group flex flex-col items-start gap-0.5 rounded-lg border p-3 hover:bg-muted">
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><ChevronLeft className="size-3.5" /> Trước</span>
              <span className="font-medium group-hover:underline">{navLabel(prev)}</span>
            </Link>
          ) : <span />}
          {next ? (
            <Link href={withVersion(`${pageHref}/${next.slug}`, option)} className="group flex flex-col items-end gap-0.5 rounded-lg border p-3 text-right hover:bg-muted">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">Sau <ChevronRight className="size-3.5" /></span>
              <span className="font-medium group-hover:underline">{navLabel(next)}</span>
            </Link>
          ) : <span />}
        </nav>
      )}
    </div>
  );
}
