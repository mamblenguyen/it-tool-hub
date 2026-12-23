import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getChangelogEndpoints, resolveApiVersion } from "@/modules/docs/services/api-reference";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";
import { Badge, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { buildChangelog, SECTION_LABEL, versionName, type ChangelogSection } from "@/modules/docs/lib/changelog";
import { noteHtml, type Tone } from "@/modules/docs/lib/endpoint-change";
import { displayGroupTitle } from "@/modules/docs/lib/group-sections";
import { parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";
import { formatDate } from "@/core/utils";

type Props = { params: Promise<{ space: string; version: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space, version } = await params;
  return { title: `Changelog · API ${version}`, description: "Các thay đổi của API theo từng phiên bản", alternates: { canonical: `/docs/${space}/api/${version}/changelog` } };
}

const SECTION_TONE: Record<ChangelogSection, Tone> = { BREAKING: "red", REMOVED: "red", DEPRECATED: "amber", NEW: "green", UPDATED: "blue" };
const SECTION_HINT: Record<ChangelogSection, string> = {
  BREAKING: "Code FE hiện tại có thể lỗi: cần sửa trước khi lên bản này.",
  REMOVED: "Không còn dùng được: xóa các lời gọi API này.",
  DEPRECATED: "Vẫn chạy nhưng sắp bỏ: lên kế hoạch chuyển sang API thay thế.",
  NEW: "Endpoint mới, có thể bắt đầu tích hợp.",
  UPDATED: "Thay đổi tương thích ngược: không bắt buộc sửa code.",
};

export default async function ChangelogPage({ params, searchParams }: Props) {
  const { space: spaceSlug, version } = await params;
  const { space, isMember } = await viewerSpace(spaceSlug);
  const { current } = await resolveApiVersion(space.id, version);
  if (!current) notFound();
  const sp = await searchParams;
  const moduleFilter = typeof sp.module === "string" ? sp.module : "";

  const endpoints = await getChangelogEndpoints(current.id, isMember);
  const modules = [...new Map(endpoints.map((e) => [e.group.slug, e.group.title])).entries()].sort((a, b) => a[1].localeCompare(b[1], "vi"));
  const releases = buildChangelog(moduleFilter ? endpoints.filter((e) => e.group.slug === moduleFilter) : endpoints);
  const base = `/docs/${space.slug}/api/${current.label}`;

  return (
    <div className="max-w-4xl">
      <Breadcrumbs items={[{ label: space.title, href: `/docs/${space.slug}` }, { label: `API ${current.label}`, href: base }, { label: "Changelog", href: "" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Changelog</h1>
      <p className="mt-2 text-muted-foreground">
        Các thay đổi của API theo từng phiên bản, mới nhất ở trên. Mỗi phiên bản liệt kê trước những gì <strong>cần FE xử lý</strong> (breaking, đã gỡ, deprecated), sau đó là phần thêm mới và thay đổi tương thích.
      </p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Module</span>
          <Select name="module" defaultValue={moduleFilter} className="w-72 max-w-full">
            <option value="">Tất cả module</option>
            {modules.map(([slug, title]) => <option key={slug} value={slug}>{displayGroupTitle(title)}</option>)}
          </Select>
        </label>
        <Button type="submit" variant="outline">Lọc</Button>
        {moduleFilter && <Link href={`${base}/changelog`} className="pb-2 text-sm text-primary hover:underline">Bỏ lọc</Link>}
      </form>

      {releases.length > 0 && (
        <nav aria-label="Các phiên bản" className="mt-6 flex flex-wrap gap-1.5">
          {releases.map((r) => {
            const breaking = r.sections.find((s) => s.kind === "BREAKING" || s.kind === "REMOVED");
            return (
              <a key={r.label} href={`#${anchor(r.label)}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs hover:bg-muted">
                {versionName(r.label)}
                {breaking && <AlertTriangle className="size-3 text-red-600 dark:text-red-400" aria-label="có thay đổi phá vỡ" />}
              </a>
            );
          })}
        </nav>
      )}

      <div className="mt-8 space-y-12">
        {releases.map((r) => (
          <section key={r.label} id={anchor(r.label)} className="scroll-mt-20">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b pb-2">
              <h2 className="font-mono text-2xl font-semibold">{versionName(r.label)}</h2>
              {r.date && <span className="text-sm text-muted-foreground">{formatDate(r.date)}</span>}
              <span className="ml-auto flex flex-wrap gap-1">
                {r.sections.map((s) => <Badge key={s.kind} tone={SECTION_TONE[s.kind]}>{s.items.length} {SECTION_LABEL[s.kind].replace(" (Breaking)", "").toLowerCase()}</Badge>)}
              </span>
            </div>

            <div className="mt-4 space-y-6">
              {r.sections.map((s) => (
                <div key={s.kind}>
                  <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <Badge tone={SECTION_TONE[s.kind]} className="gap-1">{(s.kind === "BREAKING" || s.kind === "REMOVED") && <AlertTriangle className="size-3" />}{SECTION_LABEL[s.kind]}</Badge>
                    <span className="font-normal text-muted-foreground">{SECTION_HINT[s.kind]}</span>
                  </h3>
                  <ul className="mt-2 divide-y rounded-lg border">
                    {s.items.map((it) => (
                      <li key={`${it.endpointId}-${it.current}`} className="space-y-1.5 px-3 py-2.5">
                        <Link href={`${base}/${it.group.slug}/${it.slug}`} className="flex flex-wrap items-center gap-2 hover:underline">
                          <MethodBadge method={it.method} />
                          <code className={`font-mono text-sm ${s.kind === "REMOVED" ? "line-through decoration-red-500/70" : ""}`}>{it.path}</code>
                          <span className="text-sm">{parseEndpointAccess(it.summary).title}</span>
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {displayGroupTitle(it.group.title)}
                          {!it.current && " · đã có phiên bản mới hơn"}
                        </p>
                        {it.notes.length > 0 && (
                          <ul className="space-y-0.5 text-sm">
                            {it.notes.map((n, i) => (
                              <li key={i} className="flex gap-2">
                                {n.breaking ? <AlertTriangle className="mt-1 size-3.5 shrink-0 text-red-600 dark:text-red-400" /> : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />}
                                <span className={n.breaking ? "text-red-700 dark:text-red-300" : undefined} dangerouslySetInnerHTML={{ __html: noteHtml(n.text) }} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
        {releases.length === 0 && (
          <p className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
            Chưa có thay đổi nào. Changelog được tạo tự động khi bạn import file API có endpoint mới hoặc thay đổi so với bản đang có.
          </p>
        )}
      </div>
    </div>
  );
}

const anchor = (label: string) => `v${label.replace(/^v/i, "").replace(/[^a-zA-Z0-9.-]/g, "-")}`;
