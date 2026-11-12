"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Play, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/core/utils";
import type { BodyField } from "@/modules/docs/lib/body-fields";
import { encodeMultipart, encodeUrlencoded, toFormPairs } from "@/modules/docs/lib/form-encode";

type Param = { location: string; name: string; required: boolean; example: string };
type Result = { status: number; statusText: string; headers?: Record<string, string>; body: string; truncated: boolean; durationMs: number } | { error: string };
type Kind = "string" | "number" | "boolean" | "json";
type Row = { key: string; kind: Kind; value: string; checked: boolean; field?: BodyField };

/** JSON bodies are re-indented so they read as a tree; anything else (HTML, text, a cut-off body) is shown as is. */
function prettyBody(body: string, truncated: boolean): string {
  if (truncated) return body;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function kindOfField(f?: BodyField): Kind {
  if (!f) return "string";
  if (f.type === "boolean") return "boolean";
  if (f.type === "integer" || f.type === "number") return "number";
  if (f.type === "array" || f.type === "object") return "json";
  return "string";
}

function rowOf(key: string, v: unknown, field?: BodyField): Row {
  if (typeof v === "boolean") return { key, kind: "boolean", value: "", checked: v, field };
  if (typeof v === "number") return { key, kind: "number", value: String(v), checked: false, field };
  if (v !== null && typeof v === "object") return { key, kind: "json", value: JSON.stringify(v, null, 2), checked: false, field };
  if (typeof v === "string") return { key, kind: "string", value: v, checked: false, field };
  return { key, kind: kindOfField(field), value: "", checked: false, field };
}

/** JSON text → editable rows (the keys present in the text, then the schema fields that are not in it yet). */
function rowsFromBody(body: string, fields: BodyField[]): { rows: Row[] } | { error: string } {
  let obj: unknown = {};
  if (body.trim()) {
    try {
      obj = JSON.parse(body);
    } catch {
      return { error: "Body JSON chưa hợp lệ — sửa ở tab JSON trước." };
    }
  }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return { error: "Body không phải một object JSON nên không hiển thị dạng form được." };
  const meta = new Map(fields.map((f) => [f.name, f]));
  const rows = Object.entries(obj as Record<string, unknown>).map(([k, v]) => rowOf(k, v, meta.get(k)));
  for (const f of fields) if (!(f.name in (obj as object))) rows.push(rowOf(f.name, undefined, f));
  return { rows };
}

/** Rows → JSON text. Empty values are left out so optional fields are not sent as "". */
function bodyFromRows(rows: Row[]): string {
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    const key = r.key.trim();
    if (!key) continue;
    if (r.kind === "boolean") {
      if (r.checked || r.field?.required) out[key] = r.checked;
      continue;
    }
    if (r.value === "") continue;
    if (r.kind === "number") out[key] = Number.isNaN(Number(r.value)) ? r.value : Number(r.value);
    else if (r.kind === "json") {
      try {
        out[key] = JSON.parse(r.value);
      } catch {
        out[key] = r.value;
      }
    } else out[key] = r.value;
  }
  return JSON.stringify(out, null, 2);
}

export function TryIt(props: {
  endpointId: string;
  method: string;
  path: string;
  servers: string[];
  authRequired: boolean;
  params: Param[];
  initialBody: string;
  /** Top-level body properties from the schema, used to label the Form tab. */
  fields?: BodyField[];
  contentType?: string | null;
}) {
  const fields = props.fields ?? [];
  const hasBody = props.method !== "GET" && props.method !== "DELETE";
  const [server, setServer] = useState(props.servers[0]);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(props.params.map((p) => [`${p.location}:${p.name}`, p.example])));
  const [token, setToken] = useState("");
  const [body, setBody] = useState(props.initialBody);
  const [tab, setTab] = useState<"json" | "form">("json");
  const [rows, setRows] = useState<Row[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const multipart = (props.contentType ?? "").includes("multipart");

  function switchTab(next: "json" | "form") {
    if (next === "form") {
      const r = rowsFromBody(body, fields);
      if ("error" in r) return setFormError(r.error);
      setRows(r.rows);
    }
    setFormError(null);
    setTab(next);
  }

  function updateRows(next: Row[]) {
    setRows(next);
    setBody(bodyFromRows(next));
  }

  async function run() {
    setLoading(true);
    setResult(null);
    let path = props.path;
    const query: Record<string, string> = {};
    const headers: Record<string, string> = {};
    for (const p of props.params) {
      const v = values[`${p.location}:${p.name}`]?.trim();
      if (!v) continue;
      if (p.location === "PATH") path = path.replace(`{${p.name}}`, encodeURIComponent(v));
      else if (p.location === "QUERY") query[p.name] = v;
      else if (p.location === "HEADER") headers[p.name] = v;
    }
    if (token) headers["Authorization"] = `Bearer ${token}`;

    let payload: string | undefined = body.trim() || undefined;
    if (hasBody && payload) {
      if (tab === "form") {
        // The Form tab sends real form data (not JSON): multipart when the endpoint expects it, urlencoded otherwise.
        try {
          const pairs = toFormPairs(JSON.parse(payload));
          if (multipart) {
            const boundary = `----TryIt${Math.random().toString(36).slice(2)}`;
            payload = encodeMultipart(pairs, boundary);
            headers["Content-Type"] = `multipart/form-data; boundary=${boundary}`;
          } else {
            payload = encodeUrlencoded(pairs);
            headers["Content-Type"] = "application/x-www-form-urlencoded";
          }
        } catch {
          setLoading(false);
          return setResult({ error: "Body JSON chưa hợp lệ." });
        }
      } else {
        headers["Content-Type"] = "application/json";
      }
    }
    try {
      const res = await fetch("/api/try-it", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ server, method: props.method, path, query, headers, body: payload }),
      });
      setResult(await res.json());
    } catch {
      setResult({ error: "Không gọi được proxy" });
    } finally {
      setLoading(false);
    }
  }

  const tabBtn = (id: "json" | "form", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => switchTab(id)}
      className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium", tab === id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <h3 className="text-sm font-semibold">Thử API</h3>
      {props.servers.length > 1 && (
        <Select value={server} onChange={(e) => setServer(e.target.value)} aria-label="Server">
          {props.servers.map((s) => <option key={s}>{s}</option>)}
        </Select>
      )}
      {props.authRequired && (
        <Input type="password" autoComplete="off" placeholder="Bearer token (chỉ gửi một lần, không lưu)" value={token} onChange={(e) => setToken(e.target.value)} aria-label="API token" />
      )}
      {props.params.map((p) => (
        <div key={`${p.location}:${p.name}`} className="flex items-center gap-2 text-sm">
          <code className="w-32 shrink-0 truncate font-mono text-xs" title={p.name}>{p.name}{p.required && <span className="text-destructive">*</span>}</code>
          <Input value={values[`${p.location}:${p.name}`] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [`${p.location}:${p.name}`]: e.target.value }))} placeholder={p.location.toLowerCase()} aria-label={p.name} />
        </div>
      ))}

      {hasBody && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div role="tablist" aria-label="Dạng body" className="inline-flex rounded-lg bg-muted p-0.5">
              {tabBtn("json", "JSON")}
              {tabBtn("form", "Form")}
            </div>
            {tab === "form" && <span className="text-xs text-muted-foreground">gửi dạng {multipart ? "multipart/form-data" : "x-www-form-urlencoded"}</span>}
          </div>
          {formError && <p role="alert" className="text-xs text-destructive">{formError}</p>}

          {tab === "json" ? (
            <Textarea rows={10} className="min-h-40 resize-y font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Request body" />
          ) : (
            <div className="space-y-2">
              <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                {rows.map((r, i) => {
                  const set = (patch: Partial<Row>) => updateRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <div key={i} className="space-y-1 rounded-md border p-2">
                      <div className="flex items-center gap-2">
                        <Input
                          value={r.key}
                          onChange={(e) => set({ key: e.target.value })}
                          placeholder="tên trường"
                          aria-label="Tên trường"
                          readOnly={!!r.field}
                          className={cn("h-8 flex-1 font-mono text-xs", r.field && "border-transparent bg-transparent px-0 font-semibold shadow-none")}
                        />
                        {r.field && <span className="text-[10px] text-muted-foreground">{r.field.type}</span>}
                        {r.field?.required && <span className="text-[10px] text-destructive">bắt buộc</span>}
                        {!r.field && (
                          <button type="button" aria-label="Xóa trường" onClick={() => updateRows(rows.filter((_, j) => j !== i))} className="cursor-pointer text-muted-foreground hover:text-foreground">
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                      {r.field?.type === "file" ? (
                        <p className="text-xs text-muted-foreground">Trường tải file: chưa gửi được qua “Thử API”. Dùng Postman hoặc app để thử upload.</p>
                      ) : r.kind === "boolean" ? (
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={r.checked} onChange={(e) => set({ checked: e.target.checked })} /> {r.checked ? "true (gửi 1)" : "false"}
                        </label>
                      ) : r.field?.enum ? (
                        <Select value={r.value} onChange={(e) => set({ value: e.target.value })} aria-label={r.key}>
                          <option value="">— không gửi —</option>
                          {r.field.enum.map((o) => <option key={o}>{o}</option>)}
                        </Select>
                      ) : r.kind === "json" ? (
                        <Textarea rows={3} className="resize-y font-mono text-xs" value={r.value} onChange={(e) => set({ value: e.target.value })} aria-label={r.key} placeholder="JSON (object hoặc mảng)" />
                      ) : (
                        <Input type={r.kind === "number" ? "number" : "text"} value={r.value} onChange={(e) => set({ value: e.target.value })} aria-label={r.key} />
                      )}
                      {r.field?.description && <p className="text-[11px] leading-snug text-muted-foreground">{r.field.description}</p>}
                    </div>
                  );
                })}
                {rows.length === 0 && <p className="text-xs text-muted-foreground">Chưa có trường nào. Bấm “Thêm trường”.</p>}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => updateRows([...rows, { key: "", kind: "string", value: "", checked: false }])}>
                <Plus className="size-3.5" /> Thêm trường
              </Button>
            </div>
          )}
        </div>
      )}

      <Button size="sm" onClick={run} disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Gửi request
      </Button>

      {result && ("error" in result ? (
        <p className="text-sm text-destructive">{result.error}</p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={result.status < 300 ? "green" : result.status < 500 ? "amber" : "red"}>{result.status} {result.statusText}</Badge>
            <span className="text-xs text-muted-foreground">{result.durationMs} ms · {new Blob([result.body]).size.toLocaleString("vi-VN")} byte</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(prettyBody(result.body, result.truncated));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch {
                  /* clipboard not available */
                }
              }}
              className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Đã chép" : "Chép"}
            </button>
          </div>
          {result.headers && Object.keys(result.headers).length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Response headers ({Object.keys(result.headers).length})</summary>
              <dl className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 font-mono">
                {Object.entries(result.headers).map(([k, v]) => (
                  <div key={k} className="break-all"><dt className="inline font-semibold">{k}: </dt><dd className="inline">{v}</dd></div>
                ))}
              </dl>
            </details>
          )}
          <pre className="max-h-[32rem] min-h-40 resize-y overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 font-mono text-xs leading-relaxed">{prettyBody(result.body, result.truncated)}{result.truncated ? "\n… (đã cắt bớt)" : ""}</pre>
        </div>
      ))}
    </div>
  );
}
