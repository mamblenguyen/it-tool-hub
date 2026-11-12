"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { deleteEndpointAction, saveEndpointAction } from "@/modules/docs/actions/api-reference";
import { ConfirmButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form";
import { slugify } from "@/core/slug";

type Param = { location: "PATH" | "QUERY" | "HEADER" | "COOKIE"; name: string; required: boolean; type: string; description: string; example: string };
type Resp = { statusCode: number; description: string; exampleJson: string };
export type EndpointFormData = {
  id: string | null; groupId: string; slug: string; method: string; path: string; summary: string; description: string; authRequired: boolean; authScheme: string;
  requiredScopes: string; tags: string; deprecated: boolean; deprecatedNote: string; published: boolean; requestContentType: string;
  requestBodySchemaJson: string; requestBodyExampleJson: string; parameters: Param[]; responses: Resp[];
};

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

export function EndpointEditor({ initial, groups, canWrite, canDelete }: { initial: EndpointFormData; groups: { id: string; title: string; version: string }[]; canWrite: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [slugTouched, setSlugTouched] = useState(!!initial.id);
  const set = <K extends keyof EndpointFormData>(k: K, v: EndpointFormData[K]) => setF((p) => ({ ...p, [k]: v }));
  const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

  function save() {
    start(async () => {
      setErrors({});
      setMessage(null);
      const { id, requiredScopes, tags, ...rest } = f;
      const res = await saveEndpointAction(id, { ...rest, requiredScopes: list(requiredScopes), tags: list(tags) });
      if (!res.ok) {
        setErrors(res.error.fields ?? {});
        return setMessage({ ok: false, text: res.error.message });
      }
      setMessage({ ok: true, text: "Đã lưu endpoint" });
      if (!id) router.replace(`/docs/manage/api/endpoints/${res.data.id}`);
      else router.refresh();
    });
  }

  const updateParam = (i: number, patch: Partial<Param>) => set("parameters", f.parameters.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const updateResp = (i: number, patch: Partial<Resp>) => set("responses", f.responses.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const ro = !canWrite;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{initial.id ? "Chỉnh sửa endpoint" : "Thêm endpoint"}</h1>
        <div className="ml-auto flex gap-2">
          {canWrite && <Button onClick={save} disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Lưu</Button>}
          {initial.id && canDelete && <ConfirmButton variant="destructive" label="Xóa" confirm="Xóa endpoint này?" action={() => deleteEndpointAction(initial.id!)} redirectTo="/docs/manage/api" />}
        </div>
      </div>
      {message && <p role={message.ok ? "status" : "alert"} className={`rounded-md border p-3 text-sm ${message.ok ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>{message.text}</p>}

      <fieldset disabled={ro} className="grid gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor="group">Nhóm</Label>
          <Select id="group" value={f.groupId} onChange={(e) => set("groupId", e.target.value)}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.version})</option>)}
          </Select>
          <FieldError message={errors.groupId} />
        </div>
        <div className="grid grid-cols-[7rem_1fr] gap-2">
          <div><Label htmlFor="method">Method</Label><Select id="method" value={f.method} onChange={(e) => set("method", e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select></div>
          <div><Label htmlFor="path">Path</Label><Input id="path" value={f.path} placeholder="/users/{id}" onChange={(e) => set("path", e.target.value)} /><FieldError message={errors.path} /></div>
        </div>
        <div>
          <Label htmlFor="summary">Tóm tắt</Label>
          <Input id="summary" value={f.summary} onChange={(e) => { set("summary", e.target.value); if (!slugTouched) set("slug", slugify(e.target.value)); }} />
          <FieldError message={errors.summary} />
        </div>
        <div><Label htmlFor="slug">Slug (anchor)</Label><Input id="slug" value={f.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} /><FieldError message={errors.slug} /></div>
        <div className="md:col-span-2"><Label htmlFor="desc">Mô tả (Markdown)</Label><Textarea id="desc" rows={5} value={f.description} onChange={(e) => set("description", e.target.value)} /></div>

        <div className="space-y-2 rounded-lg border p-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.authRequired} onChange={(e) => set("authRequired", e.target.checked)} /> Yêu cầu xác thực</label>
          <div><Label htmlFor="scheme">Scheme</Label><Input id="scheme" value={f.authScheme} placeholder="bearerAuth" onChange={(e) => set("authScheme", e.target.value)} /></div>
          <div><Label htmlFor="scopes">Scopes (phẩy)</Label><Input id="scopes" value={f.requiredScopes} onChange={(e) => set("requiredScopes", e.target.value)} /></div>
        </div>
        <div className="space-y-2 rounded-lg border p-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} /> Hiển thị công khai</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.deprecated} onChange={(e) => set("deprecated", e.target.checked)} /> Deprecated</label>
          <div><Label htmlFor="depnote">Ghi chú deprecated</Label><Input id="depnote" value={f.deprecatedNote} onChange={(e) => set("deprecatedNote", e.target.value)} /></div>
          <div><Label htmlFor="tags">Tags (phẩy)</Label><Input id="tags" value={f.tags} onChange={(e) => set("tags", e.target.value)} /></div>
        </div>

        <div className="space-y-2 md:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Tham số</h2>
            <Button type="button" variant="outline" size="sm" onClick={() => set("parameters", [...f.parameters, { location: "QUERY", name: "", required: false, type: "string", description: "", example: "" }])}><Plus className="size-3.5" /> Thêm</Button>
          </div>
          {f.parameters.map((p, i) => (
            <div key={i} className="grid items-center gap-2 rounded-lg border p-2 md:grid-cols-[7rem_1fr_7rem_auto_2fr_1fr_auto]">
              <Select aria-label="Vị trí" value={p.location} onChange={(e) => updateParam(i, { location: e.target.value as Param["location"] })}><option>PATH</option><option>QUERY</option><option>HEADER</option><option>COOKIE</option></Select>
              <Input aria-label="Tên" placeholder="name" value={p.name} onChange={(e) => updateParam(i, { name: e.target.value })} />
              <Input aria-label="Kiểu" placeholder="string" value={p.type} onChange={(e) => updateParam(i, { type: e.target.value })} />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={p.required} onChange={(e) => updateParam(i, { required: e.target.checked })} /> bắt buộc</label>
              <Input aria-label="Mô tả" placeholder="mô tả" value={p.description} onChange={(e) => updateParam(i, { description: e.target.value })} />
              <Input aria-label="Ví dụ" placeholder="ví dụ" value={p.example} onChange={(e) => updateParam(i, { example: e.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Xóa tham số" onClick={() => set("parameters", f.parameters.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          {Object.entries(errors).filter(([k]) => k.startsWith("parameters")).map(([k, v]) => <FieldError key={k} message={`${k}: ${v}`} />)}
        </div>

        <div className="space-y-2 md:col-span-2">
          <h2 className="font-semibold">Request body</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <div><Label htmlFor="ct">Content-Type</Label><Input id="ct" value={f.requestContentType} placeholder="application/json" onChange={(e) => set("requestContentType", e.target.value)} /></div>
            <div><Label htmlFor="rbs">JSON Schema</Label><Textarea id="rbs" rows={7} className="font-mono text-xs" value={f.requestBodySchemaJson} onChange={(e) => set("requestBodySchemaJson", e.target.value)} /><FieldError message={errors.requestBodySchemaJson} /></div>
            <div><Label htmlFor="rbe">Ví dụ (JSON)</Label><Textarea id="rbe" rows={7} className="font-mono text-xs" value={f.requestBodyExampleJson} onChange={(e) => set("requestBodyExampleJson", e.target.value)} /><FieldError message={errors.requestBodyExampleJson} /></div>
          </div>
        </div>

        <div className="space-y-2 md:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Responses</h2>
            <Button type="button" variant="outline" size="sm" onClick={() => set("responses", [...f.responses, { statusCode: 200, description: "", exampleJson: "" }])}><Plus className="size-3.5" /> Thêm</Button>
          </div>
          {f.responses.map((r, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-2 md:grid-cols-[6rem_1fr_2fr_auto]">
              <Input aria-label="Status" type="number" value={r.statusCode} onChange={(e) => updateResp(i, { statusCode: Number(e.target.value) })} />
              <Input aria-label="Mô tả" placeholder="mô tả" value={r.description} onChange={(e) => updateResp(i, { description: e.target.value })} />
              <Textarea aria-label="Ví dụ JSON" rows={3} className="font-mono text-xs" placeholder='{"ok": true}' value={r.exampleJson} onChange={(e) => updateResp(i, { exampleJson: e.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Xóa response" onClick={() => set("responses", f.responses.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <FieldError message={errors.responses} />
        </div>
      </fieldset>
    </div>
  );
}
