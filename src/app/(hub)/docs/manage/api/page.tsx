import Link from "@/components/link";
import { ChevronRight, Download, Plus } from "lucide-react";
import { db } from "@/core/db";
import { can } from "@/modules/docs/auth/permissions";
import { pickSpace, requireStaff } from "@/modules/docs/admin";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label, Select } from "@/components/ui/form";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";
import { ChangeBadges } from "@/modules/docs/components/docs/change-badge";
import { ImportForm } from "@/modules/docs/components/admin/import-form";
import { GroupImport } from "@/modules/docs/components/admin/group-import";
import { maxImportBytes } from "@/modules/docs/lib/import-limits";
import { loadImportLimits } from "@/modules/docs/lib/import-limits-server";
import { deleteApiGroup, deleteApiServer, deleteApiVersion, saveApiGroup, saveApiServer, saveApiVersion, toggleTryIt, updateApiVersionFlags } from "@/modules/docs/actions/structure";
import { formatDate } from "@/core/utils";
import { groupBySection } from "@/modules/docs/lib/group-sections";
import { METHODS, buildEndpointWhere, isFiltering, parseEndpointFilter } from "@/modules/docs/lib/endpoint-filter";

export const metadata = { title: "API Reference" };
// The OpenAPI import (a Server Action of this page) can take a while for big files.
export const maxDuration = 60;

export default async function AdminApiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  await loadImportLimits();
  const sp = await searchParams;
  const { spaces, current, role } = await pickSpace(user, typeof sp.space === "string" ? sp.space : undefined);
  const canWrite = can(role, "api:write");
  const canImport = can(role, "api:import");
  const canDelete = can(role, "api:delete");
  const canSpace = can(user.role, "space:manage");

  if (!current) return <p>Bạn chưa thuộc dự án nào.</p>;
  const versions = await db.apiVersion.findMany({ where: { spaceId: current.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const version = versions.find((v) => v.label === sp.version) ?? versions.find((v) => v.isDefault) ?? versions[0];
  const filter = parseEndpointFilter(sp);
  const filtering = isFiltering(filter);
  const [allGroups, servers, imports] = await Promise.all([
    version ? db.apiGroup.findMany({ where: { versionId: version.id }, orderBy: [{ position: "asc" }], include: { endpoints: { where: buildEndpointWhere(filter), orderBy: [{ position: "asc" }, { path: "asc" }], select: { id: true, method: true, path: true, summary: true, deprecated: true, published: true, createdAt: true, updatedAt: true, versionLabel: true, changeKind: true, breaking: true, changedAt: true } } } }) : [],
    db.apiServer.findMany({ where: { spaceId: current.id }, orderBy: { url: "asc" } }),
    db.openApiImport.findMany({ where: { spaceId: current.id }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const groups = allGroups.filter((g) => (!filter.group || g.id === filter.group) && (!filtering || g.endpoints.length > 0 || (!filter.q && !filter.method && !filter.status && !filter.from && !filter.to)));
  const matched = groups.reduce((n, g) => n + g.endpoints.length, 0);
  const q = (extra: Record<string, string>) => new URLSearchParams({ space: current.slug, ...extra }).toString();

  const entries = groupBySection(groups);
  const groupCard = (g: (typeof groups)[number], label: string) => (
              <div key={g.id} className="rounded-lg border">
                <div className="flex flex-wrap items-center gap-2 border-b bg-muted/50 p-3">
                  <strong>{label}</strong><code className="text-xs text-muted-foreground">{g.slug}</code>
                  <span className="ml-auto flex gap-2">
                    {canWrite && <Button asChild size="sm" variant="outline"><Link href={`/docs/manage/api/endpoints/new?groupId=${g.id}`}><Plus className="size-3.5" /> Endpoint</Link></Button>}
                    {canDelete && <ConfirmButton variant="destructive" label="Xóa nhóm" confirm={`Xóa nhóm "${g.title}" và mọi endpoint?`} action={deleteApiGroup.bind(null, g.id)} />}
                  </span>
                </div>
                {canImport && version && <GroupImport versionId={version.id} groupId={g.id} maxBytes={maxImportBytes()} />}
                <ul className="divide-y">
                  {g.endpoints.map((e) => (
                    <li key={e.id}>
                      <Link href={`/docs/manage/api/endpoints/${e.id}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted">
                        <MethodBadge method={e.method} /><code className="font-mono">{e.path}</code>
                        <span className="hidden truncate text-muted-foreground sm:inline">{e.summary}</span>
                        <span className="hidden whitespace-nowrap text-xs text-muted-foreground lg:inline">{filter.dateField === "createdAt" ? "Tạo" : "Sửa"} {formatDate(e[filter.dateField])}</span>
                        <span className="ml-auto flex items-center gap-1">{e.versionLabel && <span className="font-mono text-[11px] text-muted-foreground">v{e.versionLabel.replace(/^v/i, "")}</span>}<ChangeBadges kind={e.changeKind} breaking={e.breaking} changedAt={e.changedAt} onlyRecent />{e.deprecated && e.changeKind !== "DEPRECATED" && <Badge tone="amber">deprecated</Badge>}{!e.published && <Badge>ẩn</Badge>}</span>
                      </Link>
                    </li>
                  ))}
                  {g.endpoints.length === 0 && <li className="p-3 text-sm text-muted-foreground">{filtering ? "Không có endpoint khớp." : "Chưa có endpoint."}</li>}
                </ul>
              </div>
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">API Reference</h1>
        <div className="ml-auto flex flex-wrap gap-2 text-sm">
          {spaces.map((s) => <Link key={s.id} href={`?space=${s.slug}`} className={`rounded-md border px-3 py-1 ${s.id === current.id ? "bg-accent font-medium" : "hover:bg-muted"}`}>{s.title}</Link>)}
        </div>
      </div>

      <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
        <h2 className="font-semibold">Phiên bản</h2>
        <div className="flex flex-wrap gap-2">
          {versions.map((v) => (
            <Link key={v.id} href={`?${q({ version: v.label })}`} className={`rounded-md border px-3 py-1 text-sm ${v.id === version?.id ? "bg-accent font-medium" : "hover:bg-muted"}`}>
              {v.label} {v.isDefault && <Badge tone="blue">mặc định</Badge>} {v.deprecated && <Badge tone="amber">deprecated</Badge>}
            </Link>
          ))}
        </div>
        {version && canWrite && (
          <div className="flex flex-wrap gap-2">
            {!version.isDefault && <ConfirmButton label="Đặt làm mặc định" action={updateApiVersionFlags.bind(null, version.id, { isDefault: true })} />}
            <ConfirmButton label={version.deprecated ? "Bỏ deprecated" : "Đánh dấu deprecated"} action={updateApiVersionFlags.bind(null, version.id, { deprecated: !version.deprecated })} />
            {canDelete && <ConfirmButton variant="destructive" label="Xóa phiên bản" confirm={`Xóa phiên bản ${version.label} cùng mọi endpoint?`} action={deleteApiVersion.bind(null, version.id)} />}
          </div>
        )}
        {canWrite && (
          <ActionForm action={saveApiVersion} submitLabel="Thêm phiên bản" className="grid items-end gap-2 md:grid-cols-[8rem_1fr_auto_auto]">
            <input type="hidden" name="spaceId" value={current.id} />
            <div><Label>Nhãn</Label><Input name="label" placeholder="v2" required /></div>
            <div><Label>Tiêu đề</Label><Input name="title" /></div>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="isDefault" /> Mặc định</label>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="deprecated" /> Deprecated</label>
          </ActionForm>
        )}
      </section>

      {version && (
        <>
          <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
            <h2 className="font-semibold">Import / Export OpenAPI — {version.label}</h2>
            <div className="flex flex-wrap gap-3 text-sm">
              <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`/api/v1/spaces/${current.slug}/openapi?version=${version.label}&format=json`}><Download className="size-4" /> Export JSON</a>
              <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`/api/v1/spaces/${current.slug}/openapi?version=${version.label}&format=yaml`}><Download className="size-4" /> Export YAML</a>
            </div>
            {canImport && (
              <ImportForm versionId={version.id} maxBytes={maxImportBytes()} />
            )}
            {imports.length > 0 && (
              <ul className="divide-y text-sm">
                {imports.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2 py-1.5">
                    <Badge tone={i.status === "SUCCESS" ? "green" : "red"}>{i.status}</Badge>
                    <span>{i.filename}</span><span className="text-xs text-muted-foreground">{formatDate(i.createdAt)}</span>
                    {i.error && <span className="text-xs text-destructive">{i.error}</span>}
                    {i.summary && typeof i.summary === "object" && <span className="text-xs text-muted-foreground">{importSummaryText(i.summary as Record<string, unknown>)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-4 rounded-xl border bg-card shadow-xs p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Nhóm & endpoint — {version.label}</h2>
              {filtering && <span className="text-sm text-muted-foreground">{matched} endpoint khớp bộ lọc</span>}
            </div>
            <form method="get" className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <input type="hidden" name="space" value={current.slug} />
              <input type="hidden" name="version" value={version.label} />
              <div className="sm:col-span-2"><Label>Tên / đường dẫn</Label><Input name="q" defaultValue={filter.q} placeholder="Đăng nhập, /auth/login, operationId…" /></div>
              <div><Label>Method</Label>
                <Select name="method" defaultValue={filter.method}><option value="">Tất cả</option>{METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</Select></div>
              <div><Label>Trạng thái</Label>
                <Select name="status" defaultValue={filter.status}>
                  <option value="">Tất cả</option><option value="published">Đang hiển thị</option><option value="hidden">Đang ẩn</option><option value="deprecated">Deprecated</option>
                </Select></div>
              <div><Label>Nhóm</Label>
                <Select name="group" defaultValue={filter.group}><option value="">Tất cả nhóm</option>{allGroups.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</Select></div>
              <div><Label>Lọc theo ngày</Label>
                <Select name="dateField" defaultValue={filter.dateField}><option value="updatedAt">Ngày cập nhật</option><option value="createdAt">Ngày tạo</option></Select></div>
              <div><Label>Từ ngày</Label><Input name="from" type="date" defaultValue={filter.from} /></div>
              <div><Label>Đến ngày</Label><Input name="to" type="date" defaultValue={filter.to} /></div>
              <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
                <Button type="submit" size="sm">Lọc</Button>
                {filtering && <Button asChild size="sm" variant="outline"><Link href={`?${q({ version: version.label })}`}>Xóa bộ lọc</Link></Button>}
              </div>
            </form>
            {entries.map((e) =>
              e.kind === "flat" ? (
                groupCard(e.item, e.item.label)
              ) : (
                <details key={e.name} open={filtering || entries.length === 1 || e.items.some((g) => g.id === filter.group)} className="group rounded-xl border">
                  <summary className="flex cursor-pointer list-none items-center gap-2 bg-muted/40 px-4 py-3 font-semibold hover:bg-muted/70 [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
                    {e.name}
                    <span className="ml-auto text-xs font-normal text-muted-foreground">{e.items.length} nhóm · {e.items.reduce((n, g) => n + g.endpoints.length, 0)} endpoint</span>
                  </summary>
                  <div className="space-y-4 border-t p-4">{e.items.map((g) => groupCard(g, g.label))}</div>
                </details>
              ),
            )}
            {canWrite && (
              <ActionForm action={saveApiGroup.bind(null, null)} submitLabel="Thêm nhóm" className="grid items-end gap-2 md:grid-cols-[1fr_1fr_2fr_6rem]">
                <input type="hidden" name="versionId" value={version.id} />
                <div><Label>Tên nhóm</Label><Input name="title" required /></div>
                <div><Label>Slug</Label><Input name="slug" required /></div>
                <div><Label>Mô tả</Label><Input name="description" /></div>
                <div><Label>Thứ tự</Label><Input name="position" type="number" min={0} defaultValue={groups.length} /></div>
              </ActionForm>
            )}
          </section>
        </>
      )}

      <section className="space-y-3 rounded-xl border bg-card shadow-xs p-5">
        <h2 className="font-semibold">Base URL / Server tin cậy</h2>
        <p className="text-xs text-muted-foreground">Chỉ server được bật “Thử API” mới có thể nhận request từ proxy. Địa chỉ nội bộ bị chặn trừ khi host nằm trong biến môi trường TRYIT_ALLOWED_HOSTS.</p>
        <ul className="divide-y text-sm">
          {servers.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
              <code>{s.url}</code><span className="text-muted-foreground">{s.description}</span>
              <span className="ml-auto flex items-center gap-2">
                {s.tryItEnabled ? <Badge tone="green">Thử API: bật</Badge> : <Badge>Thử API: tắt</Badge>}
                {canSpace && <ConfirmButton label={s.tryItEnabled ? "Tắt" : "Bật thử API"} confirm={s.tryItEnabled ? undefined : `Cho phép người đọc gửi request tới ${s.url} qua proxy?`} action={toggleTryIt.bind(null, s.id, !s.tryItEnabled)} />}
                {canSpace && <ConfirmButton variant="destructive" label="Xóa" action={deleteApiServer.bind(null, s.id)} />}
              </span>
            </li>
          ))}
        </ul>
        {canSpace && (
          <ActionForm action={saveApiServer} submitLabel="Thêm server" className="grid items-end gap-2 md:grid-cols-[2fr_2fr_auto]">
            <input type="hidden" name="spaceId" value={current.id} />
            <div><Label>URL</Label><Input name="url" type="url" placeholder="https://api.example.com/v1" required /></div>
            <div><Label>Mô tả</Label><Input name="description" /></div>
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="tryItEnabled" /> Cho phép thử API</label>
          </ActionForm>
        )}
      </section>
    </div>
  );
}

/** "3 mới · 2 cập nhật (1 breaking) · 10 không đổi · 12 schema" for the import history. */
function importSummaryText(s: Record<string, unknown>): string {
  const n = (k: string) => (typeof s[k] === "number" ? (s[k] as number) : 0);
  return [
    `${n("created")} mới`,
    `${n("updated")} cập nhật${n("breaking") ? ` (${n("breaking")} breaking)` : ""}`,
    "unchanged" in s && `${n("unchanged")} không đổi`,
    n("skipped") > 0 && `${n("skipped")} bỏ qua`,
    `${n("schemas")} schema`,
  ]
    .filter(Boolean)
    .join(" · ");
}
