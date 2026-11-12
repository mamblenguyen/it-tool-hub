import { AlertTriangle, Lock } from "lucide-react";
import { Badge } from "@/components/ui/form";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";
import { SchemaView } from "@/modules/docs/components/docs/schema-view";
import { CodeTabs, type CodeTab } from "@/modules/docs/components/docs/code-tabs";
import { TryIt } from "@/modules/docs/components/docs/try-it";
import { exampleFromSchema, generateSample, SAMPLE_LANGUAGES, type SampleLanguage } from "@/modules/docs/lib/code-samples";
import { highlightCode, renderMarkdown } from "@/modules/docs/lib/markdown";
import { toStringArray } from "@/modules/docs/lib/validation";
import { bodyFieldsOf } from "@/modules/docs/lib/body-fields";
import { endpointAccessTone, parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";
import type { EndpointDetail } from "@/modules/docs/services/api-reference";
import type { EndpointContent } from "@/modules/docs/lib/endpoint-diff";
import { noteHtml, readNotes } from "@/modules/docs/lib/endpoint-change";
import { formatDate } from "@/core/utils";
import { ChangeBadges } from "@/modules/docs/components/docs/change-badge";
import { endpointHistory } from "@/modules/docs/lib/changelog";
import { compareVersions } from "@/modules/docs/lib/endpoint-diff";
import { isMarked, stateAt, type VersionOption } from "@/modules/docs/lib/release-view";

const LABELS: Record<SampleLanguage, string> = { curl: "cURL", javascript: "JavaScript", php: "PHP", python: "Python" };
const HL: Record<SampleLanguage, string> = { curl: "bash", javascript: "javascript", php: "php", python: "python" };

type Server = { url: string; description: string | null; tryItEnabled: boolean };

type Revision = EndpointDetail["revisions"][number];

/** Rebuilds an endpoint-shaped object from an archived snapshot so the same view can show an older version. */
export function fromSnapshot(endpoint: EndpointDetail, rev: Revision): EndpointDetail {
  const s = (rev.snapshot ?? {}) as Partial<EndpointContent>;
  // The revision it replaced, so its change box can say "so với vX".
  const before = endpoint.revisions.filter((r) => r.revision < rev.revision).sort((a, b) => b.revision - a.revision);
  return {
    ...endpoint,
    id: `${endpoint.id}-r${rev.revision}`,
    summary: s.summary ?? endpoint.summary,
    description: s.description ?? null,
    authRequired: s.authRequired ?? endpoint.authRequired,
    authScheme: s.authScheme ?? null,
    requiredScopes: s.requiredScopes ?? [],
    deprecated: s.deprecated ?? false,
    deprecatedNote: null,
    requestContentType: s.requestContentType ?? null,
    requestBodySchema: (s.requestBodySchema ?? null) as EndpointDetail["requestBodySchema"],
    requestBodyExample: (s.requestBodyExample ?? null) as EndpointDetail["requestBodyExample"],
    parameters: (s.parameters ?? []).map((p, i) => ({ ...p, id: `p${i}`, endpointId: endpoint.id, position: i, location: p.location as EndpointDetail["parameters"][number]["location"], schema: (p.schema ?? null) as EndpointDetail["parameters"][number]["schema"] })),
    responses: (s.responses ?? []).map((r, i) => ({ ...r, id: `r${i}`, endpointId: endpoint.id, schema: (r.schema ?? null) as EndpointDetail["responses"][number]["schema"], example: (r.example ?? null) as EndpointDetail["responses"][number]["example"] })),
    examples: [],
    revisions: before,
    versionLabel: rev.versionLabel,
    changeKind: rev.changeKind,
    breaking: rev.breaking,
    changeNotes: rev.changeNotes,
    changedAt: rev.changedAt,
  };
}

const versionName = (label: string | null | undefined) => (label ? (/^\d/.test(label) ? `v${label}` : label) : "bản trước khi có phiên bản");

/** What changed in this version, as a list a front-end developer can work through. */
function ChangeBox({ endpoint }: { endpoint: EndpointDetail }) {
  const notes = readNotes(endpoint.changeNotes);
  if (endpoint.changeKind === "INITIAL" || (notes.length === 0 && endpoint.changeKind !== "NEW")) return null;
  const previous = endpoint.revisions[0];
  const tone = endpoint.changeKind === "REMOVED" || endpoint.breaking ? "border-red-500/40 bg-red-500/5" : endpoint.changeKind === "NEW" ? "border-emerald-500/40 bg-emerald-500/5" : "border-blue-500/40 bg-blue-500/5";
  return (
    <div role="note" className={`mt-4 rounded-lg border p-3 text-sm ${tone}`}>
      <p className="font-medium">
        {endpoint.changeKind === "NEW" ? "Endpoint mới" : "Thay đổi"} trong {versionName(endpoint.versionLabel)}
        {previous && <span className="font-normal text-muted-foreground"> so với {versionName(previous.versionLabel)}</span>}
        {endpoint.changedAt && <span className="font-normal text-muted-foreground"> · {formatDate(endpoint.changedAt)}</span>}
      </p>
      {notes.length > 0 && (
        <ul className="mt-2 space-y-1">
          {notes.map((n, i) => (
            <li key={i} className="flex gap-2">
              {n.breaking ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-red-600 dark:text-red-400" /> : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-50" />}
              <span className={n.breaking ? "text-red-700 dark:text-red-300" : undefined} dangerouslySetInnerHTML={{ __html: noteHtml(n.text) }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


export type VersionLink = { label: string; href: string; active: boolean };

/**
 * The endpoint as it was in the version being read (`at`), the "other versions" badges for it, and whether it's
 * marked/archived at that point. Returns null if the endpoint did not exist yet in that version.
 * Shared by the module index (list rows) and the endpoint's own page (full view), so both agree on what "as of
 * this version" means. `hrefFor` builds the endpoint-page link for one state (current, or `?v=` for an older one).
 */
export function projectEndpoint(
  endpoint: EndpointDetail,
  at: string | null,
  option: VersionOption | null,
  hrefFor: (versionLabel: string, current: boolean) => string,
): { endpoint: EndpointDetail; marked: boolean; archived: boolean; versions: VersionLink[] } | null {
  const states = [
    ...endpoint.revisions.map((r) => ({ revision: r.revision, versionLabel: r.versionLabel, changeKind: r.changeKind, breaking: r.breaking, current: false, data: r })),
    { revision: endpoint.revision, versionLabel: endpoint.versionLabel, changeKind: endpoint.changeKind, breaking: endpoint.breaking, current: true, data: null },
  ];
  const st = stateAt(states, at);
  if (!st) return null;
  const shown = st.current || !st.data ? endpoint : fromSnapshot(endpoint, st.data);
  const versions = states
    .filter((x): x is typeof x & { versionLabel: string } => !!x.versionLabel)
    .sort((a, b) => compareVersions(b.versionLabel, a.versionLabel))
    .map((x) => ({ label: x.versionLabel, active: x.revision === st.revision, href: hrefFor(x.versionLabel, x.current) }));
  return { endpoint: shown, marked: isMarked(st, option), archived: !st.current, versions };
}

/**
 * One endpoint as it is in the version being read (see the version menu).
 * archived = an older version is shown: "Try it" is hidden because it would call today's API.
 * marked = show the change mark and change list (changes of the major version being read).
 */
export async function EndpointView({
  endpoint,
  servers,
  archived = false,
  marked = true,
  versions = [],
}: {
  endpoint: EndpointDetail;
  servers: Server[];
  archived?: boolean;
  marked?: boolean;
  versions?: VersionLink[];
}) {
  const baseUrl = endpoint.baseUrl ?? servers[0]?.url ?? "https://api.example.com";
  const body = endpoint.requestBodyExample ?? (endpoint.requestBodySchema ? exampleFromSchema(endpoint.requestBodySchema) : undefined);

  const samples: CodeTab[] = await Promise.all(
    SAMPLE_LANGUAGES.map(async (lang) => {
      // A hand-written sample overrides the generated one.
      const custom = endpoint.examples.find((e) => e.language === lang);
      const raw =
        custom?.code ??
        generateSample(lang, {
          method: endpoint.method,
          path: endpoint.path,
          baseUrl,
          authRequired: endpoint.authRequired,
          params: endpoint.parameters.map((p) => ({ location: p.location, name: p.name, required: p.required, example: p.example, type: p.type })),
          body: body ?? undefined,
          contentType: endpoint.requestContentType,
        });
      return { id: lang, label: LABELS[lang], raw, html: await highlightCode(raw, HL[lang]) };
    }),
  );

  const description = endpoint.description ? await renderMarkdown(endpoint.description) : null;
  const scopes = toStringArray(endpoint.requiredScopes);
  const grouped = (["PATH", "QUERY", "HEADER", "COOKIE"] as const).map((loc) => ({ loc, items: endpoint.parameters.filter((p) => p.location === loc) })).filter((g) => g.items.length);
  const tryServers = servers.filter((s) => s.tryItEnabled);
  const access = parseEndpointAccess(endpoint.summary);

  const responseTabs = await Promise.all(
    endpoint.responses.map(async (r) => {
      const ex = r.example ?? (r.schema ? exampleFromSchema(r.schema) : null);
      return { r, html: ex != null ? await highlightCode(JSON.stringify(ex, null, 2), "json") : null };
    }),
  );

  const removed = endpoint.changeKind === "REMOVED";
  const history = endpointHistory(endpoint);

  const content = (
    <>
      {marked && <ChangeBox endpoint={endpoint} />}

      {removed && (
        <div role="note" className="mt-4 flex gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" />
          <span>Endpoint này <strong>đã bị gỡ</strong>. Hãy xóa các lời gọi tới API này ở phía client.</span>
        </div>
      )}

      {endpoint.deprecated && !removed && (
        <div role="note" className="mt-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>{endpoint.deprecatedNote ?? "Endpoint này đã bị deprecated và có thể bị gỡ bỏ trong tương lai."}</span>
        </div>
      )}

      <div className="mt-6 grid gap-8 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          {description && <div className="doc-prose" dangerouslySetInnerHTML={{ __html: description.html }} />}

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Lock className="size-4 text-muted-foreground" />
            {endpoint.authRequired ? (
              <>
                <span>Yêu cầu xác thực{endpoint.authScheme ? `: ${endpoint.authScheme}` : ""}</span>
                {scopes.map((s) => <Badge key={s}><code>{s}</code></Badge>)}
              </>
            ) : (
              <span className="text-muted-foreground">Không yêu cầu xác thực</span>
            )}
          </div>

          {grouped.map(({ loc, items }) => (
            <div key={loc}>
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{loc === "PATH" ? "Path parameters" : loc === "QUERY" ? "Query parameters" : loc === "HEADER" ? "Headers" : "Cookies"}</h3>
              <ul>
                {items.map((p) => (
                  <li key={p.id} className="border-b py-2 last:border-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <code className="font-mono font-semibold">{p.name}</code>
                      <span className="text-xs text-muted-foreground">{p.type}</span>
                      {p.required && <Badge tone="red">required</Badge>}
                    </div>
                    {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {endpoint.requestBodySchema != null && (
            <div>
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Request body <span className="font-normal normal-case">({endpoint.requestContentType ?? "application/json"})</span></h3>
              <SchemaView schema={endpoint.requestBodySchema} />
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          {samples.length > 0 && <CodeTabs tabs={samples} />}
          {!archived && !removed && tryServers.length > 0 && (
            <TryIt
              endpointId={endpoint.id}
              method={endpoint.method}
              path={endpoint.path}
              servers={tryServers.map((s) => s.url)}
              authRequired={endpoint.authRequired}
              params={endpoint.parameters.filter((p) => p.location !== "COOKIE").map((p) => ({ location: p.location, name: p.name, required: p.required, example: p.example ?? "" }))}
              initialBody={body != null && endpoint.method !== "GET" ? JSON.stringify(body, null, 2) : ""}
              fields={bodyFieldsOf(endpoint.requestBodySchema)}
              contentType={endpoint.requestContentType}
            />
          )}
          {responseTabs.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Responses</h3>
              <div className="space-y-3">
                {responseTabs.map(({ r, html }) => (
                  <details key={r.id} open={r.statusCode < 300} className="overflow-hidden rounded-lg border">
                    <summary className="flex cursor-pointer items-center gap-2 bg-muted/50 px-3 py-2 text-sm">
                      <Badge tone={r.statusCode < 300 ? "green" : r.statusCode < 500 ? "amber" : "red"}>{r.statusCode}</Badge>
                      <span>{r.description}</span>
                    </summary>
                    {html && <div className="doc-prose [&_pre]:m-0 [&_pre]:rounded-none [&_pre]:border-0" dangerouslySetInnerHTML={{ __html: html }} />}
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <section id={endpoint.slug} className="scroll-mt-20 border-b py-10 last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <MethodBadge method={endpoint.method} />
        <code className={`break-all font-mono text-sm ${removed ? "line-through decoration-red-500/70" : ""}`}>{endpoint.path}</code>
        {endpoint.deprecated && endpoint.changeKind !== "DEPRECATED" && <Badge tone="amber">Deprecated</Badge>}
        {marked && <ChangeBadges kind={endpoint.changeKind} breaking={endpoint.breaking} changedAt={endpoint.changedAt} />}
        {endpoint.versionLabel && <span className="rounded-md border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground" title="Phiên bản của nội dung đang hiển thị">{versionName(endpoint.versionLabel)}</span>}
      </div>
      {(history.added || history.updated) && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {history.added && <>Thêm ở <span className="font-mono">{versionName(history.added)}</span></>}
          {history.added && history.updated && " · "}
          {history.updated && <>Cập nhật ở <span className="font-mono">{versionName(history.updated)}</span></>}
          {endpoint.changedAt && endpoint.changeKind !== "INITIAL" && <> · {formatDate(endpoint.changedAt)}</>}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {access.roles.map((role) => (
          <Badge key={role} tone={endpointAccessTone(role)} className="font-mono">
            {role}
          </Badge>
        ))}
        <h2 className="text-2xl font-semibold">{access.title}</h2>
      </div>
      {versions.length > 1 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Các phiên bản:
          {versions.map((v) => (
            <a
              key={v.label}
              href={v.href}
              aria-current={v.active ? "true" : undefined}
              className={`rounded-md border px-1.5 py-0.5 font-mono ${v.active ? "border-primary/40 bg-accent font-medium text-accent-foreground" : "hover:bg-muted"}`}
              title={v.active ? "Đang xem" : `Xem endpoint này như ở ${versionName(v.label)}`}
            >
              {versionName(v.label)}
            </a>
          ))}
        </p>
      )}

      {content}
    </section>
  );
}
