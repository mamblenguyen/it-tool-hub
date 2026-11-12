/**
 * Compares two versions of an endpoint and explains the difference in words a front-end developer can act on.
 * Pure functions, no database access: used by the OpenAPI import and covered by endpoint-diff.test.ts.
 */

export type ContentParam = { location: string; name: string; required: boolean; type: string; description: string | null; example: string | null; schema: unknown };
export type ContentResponse = { statusCode: number; description: string | null; contentType: string | null; schema: unknown; example: unknown };

/** Everything that makes up the documented contract of an endpoint (not its slug, group, position or visibility). */
export type EndpointContent = {
  summary: string;
  description: string | null;
  authRequired: boolean;
  authScheme: string | null;
  requiredScopes: string[];
  deprecated: boolean;
  requestContentType: string | null;
  requestBodySchema: unknown;
  requestBodyExample: unknown;
  parameters: ContentParam[];
  responses: ContentResponse[];
};

/** One detected change. `breaking` = existing client code may stop working. */
export type ChangeNote = { text: string; breaking?: boolean };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const orNull = <T>(v: T | undefined | null): T | null => (v === undefined ? null : v);

/** JSON with sorted keys and undefined → null, so content read back from Postgres jsonb compares equal to the file. */
export function stableStringify(value: unknown): string {
  if (value === undefined || value === null) return "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isObj(value)) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Puts content in a canonical shape: nulls instead of undefined, parameters and responses in a fixed order. */
export function normalizeContent(c: EndpointContent): EndpointContent {
  const params = new Map<string, ContentParam>();
  for (const p of c.parameters) {
    const key = `${p.location}:${p.name}`;
    if (!params.has(key)) {
      params.set(key, { location: p.location, name: p.name, required: !!p.required, type: p.type || "string", description: orNull(p.description), example: orNull(p.example), schema: orNull(p.schema) });
    }
  }
  const responses = new Map<number, ContentResponse>();
  for (const r of c.responses) {
    if (!responses.has(r.statusCode)) {
      responses.set(r.statusCode, { statusCode: r.statusCode, description: orNull(r.description), contentType: orNull(r.contentType), schema: orNull(r.schema), example: orNull(r.example) });
    }
  }
  return {
    summary: c.summary,
    description: orNull(c.description),
    authRequired: !!c.authRequired,
    authScheme: c.authRequired ? orNull(c.authScheme) : null,
    requiredScopes: [...(c.requiredScopes ?? [])].sort(),
    deprecated: !!c.deprecated,
    requestContentType: orNull(c.requestContentType),
    requestBodySchema: orNull(c.requestBodySchema),
    requestBodyExample: orNull(c.requestBodyExample),
    parameters: [...params.values()].sort((a, b) => `${a.location}:${a.name}`.localeCompare(`${b.location}:${b.name}`)),
    responses: [...responses.values()].sort((a, b) => a.statusCode - b.statusCode),
  };
}

export function sameContent(a: EndpointContent, b: EndpointContent): boolean {
  return stableStringify(normalizeContent(a)) === stableStringify(normalizeContent(b));
}

const LOCATION_LABEL: Record<string, string> = { PATH: "path", QUERY: "query", HEADER: "header", COOKIE: "cookie" };
const MAX_NOTES = 40;
const MAX_DEPTH = 8;

function typeOf(s: Obj): string | null {
  const t = s.type;
  if (Array.isArray(t)) return t.filter((x) => x !== "null").join("|") || null;
  return typeof t === "string" ? t : null;
}
const nullable = (s: Obj) => s.nullable === true || (Array.isArray(s.type) && s.type.includes("null"));
const code = (path: string) => `\`${path}\``;

/**
 * Walks two JSON schemas side by side.
 * `mode` decides what counts as breaking: a client SENDS a request (new required input breaks it) and
 * READS a response (a field that disappears or changes type breaks it).
 */
function diffSchema(a: unknown, b: unknown, path: string, mode: "request" | "response", out: ChangeNote[], depth = 0) {
  if (out.length >= MAX_NOTES || depth > MAX_DEPTH || !isObj(a) || !isObj(b)) return;
  const label = path || "(gốc)";
  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta && tb && ta !== tb) {
    out.push({ text: `${code(label)}: đổi kiểu ${ta} → ${tb}`, breaking: true });
    return;
  }
  if (typeof a.format === "string" && typeof b.format === "string" && a.format !== b.format) {
    out.push({ text: `${code(label)}: đổi định dạng ${a.format} → ${b.format}`, breaking: true });
  }
  if (path && nullable(a) !== nullable(b)) {
    const nowNullable = nullable(b);
    out.push({ text: `${code(label)}: ${nowNullable ? "có thể là null" : "không còn nhận null"}`, breaking: mode === "response" ? nowNullable : !nowNullable });
  }
  if (Array.isArray(a.enum) && Array.isArray(b.enum)) {
    const before = a.enum.map((v) => JSON.stringify(v));
    const after = b.enum.map((v) => JSON.stringify(v));
    const added = after.filter((v) => !before.includes(v));
    const removed = before.filter((v) => !after.includes(v));
    if (added.length) out.push({ text: `${code(label)}: thêm giá trị ${added.join(", ")}`, breaking: mode === "response" });
    if (removed.length) out.push({ text: `${code(label)}: bỏ giá trị ${removed.join(", ")}`, breaking: mode === "request" });
  }

  const pa = isObj(a.properties) ? a.properties : null;
  const pb = isObj(b.properties) ? b.properties : null;
  if (pa || pb) {
    const ra = new Set(Array.isArray(a.required) ? a.required : []);
    const rb = new Set(Array.isArray(b.required) ? b.required : []);
    const join = (k: string) => (path ? `${path}.${k}` : k);
    for (const k of Object.keys(pb ?? {})) {
      if (out.length >= MAX_NOTES) return;
      if (!pa || !(k in pa)) {
        if (mode === "request") out.push(rb.has(k) ? { text: `Thêm field bắt buộc ${code(join(k))}`, breaking: true } : { text: `Thêm field ${code(join(k))} (không bắt buộc)` });
        else out.push({ text: `Thêm field ${code(join(k))}` });
      }
    }
    for (const k of Object.keys(pa ?? {})) {
      if (out.length >= MAX_NOTES) return;
      if (!pb || !(k in pb)) out.push({ text: `Bỏ field ${code(join(k))}`, breaking: mode === "response" });
      else {
        if (mode === "request" && !ra.has(k) && rb.has(k)) out.push({ text: `${code(join(k))} chuyển thành bắt buộc`, breaking: true });
        if (mode === "request" && ra.has(k) && !rb.has(k)) out.push({ text: `${code(join(k))} không còn bắt buộc` });
        diffSchema(pa![k], pb[k], join(k), mode, out, depth + 1);
      }
    }
  }
  if (isObj(a.items) || isObj(b.items)) diffSchema(a.items, b.items, `${path}[]`, mode, out, depth + 1);
}

const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Lists what changed from `before` to `after`. Empty when only examples or wording inside schemas changed. */
export function diffEndpoint(before: EndpointContent, after: EndpointContent): { notes: ChangeNote[]; breaking: boolean } {
  const a = normalizeContent(before);
  const b = normalizeContent(after);
  const notes: ChangeNote[] = [];

  if (a.summary !== b.summary) notes.push({ text: `Đổi tiêu đề: “${short(a.summary)}” → “${short(b.summary)}”` });
  if (a.description !== b.description) notes.push({ text: "Cập nhật mô tả" });

  if (!a.authRequired && b.authRequired) notes.push({ text: "Bắt buộc đăng nhập (trước đây công khai)", breaking: true });
  else if (a.authRequired && !b.authRequired) notes.push({ text: "Không còn yêu cầu đăng nhập" });
  else if (a.authScheme !== b.authScheme) notes.push({ text: `Đổi kiểu xác thực ${a.authScheme ?? "—"} → ${b.authScheme ?? "—"}`, breaking: true });
  const newScopes = b.requiredScopes.filter((s) => !a.requiredScopes.includes(s));
  if (newScopes.length) notes.push({ text: `Cần thêm quyền: ${newScopes.map(code).join(", ")}`, breaking: true });

  if (!a.deprecated && b.deprecated) notes.push({ text: "Đánh dấu deprecated: nên chuyển sang API thay thế" });
  if (a.deprecated && !b.deprecated) notes.push({ text: "Bỏ đánh dấu deprecated" });

  // Parameters
  const key = (p: ContentParam) => `${p.location}:${p.name}`;
  const pa = new Map(a.parameters.map((p) => [key(p), p]));
  const pb = new Map(b.parameters.map((p) => [key(p), p]));
  for (const [k, p] of pb) {
    const where = `${LOCATION_LABEL[p.location] ?? p.location}`;
    const old = pa.get(k);
    if (!old) {
      notes.push(p.required ? { text: `Thêm tham số bắt buộc ${code(p.name)} (${where})`, breaking: true } : { text: `Thêm tham số ${code(p.name)} (${where}, không bắt buộc)` });
      continue;
    }
    if (!old.required && p.required) notes.push({ text: `Tham số ${code(p.name)} (${where}) chuyển thành bắt buộc`, breaking: true });
    if (old.required && !p.required) notes.push({ text: `Tham số ${code(p.name)} (${where}) không còn bắt buộc` });
    if (old.type !== p.type) notes.push({ text: `Tham số ${code(p.name)} (${where}): đổi kiểu ${old.type} → ${p.type}`, breaking: true });
    else {
      const sub: ChangeNote[] = [];
      diffSchema(old.schema, p.schema, "", "request", sub);
      for (const n of sub) notes.push({ ...n, text: `Tham số ${code(p.name)} (${where}): ${n.text.replace(/^`\(gốc\)`: /, "")}` });
    }
    if (old.description !== p.description) notes.push({ text: `Cập nhật mô tả tham số ${code(p.name)}` });
  }
  for (const [k, p] of pa) if (!pb.has(k)) notes.push({ text: `Bỏ tham số ${code(p.name)} (${LOCATION_LABEL[p.location] ?? p.location})` });

  // Request body
  if (a.requestBodySchema == null && b.requestBodySchema != null) notes.push({ text: "Thêm request body", breaking: true });
  else if (a.requestBodySchema != null && b.requestBodySchema == null) notes.push({ text: "Bỏ request body" });
  else {
    if (a.requestContentType !== b.requestContentType && a.requestBodySchema != null) {
      notes.push({ text: `Request body: đổi Content-Type ${a.requestContentType ?? "—"} → ${b.requestContentType ?? "—"}`, breaking: true });
    }
    const sub: ChangeNote[] = [];
    diffSchema(a.requestBodySchema, b.requestBodySchema, "", "request", sub);
    for (const n of sub) notes.push({ ...n, text: `Request body: ${lowerFirst(n.text)}` });
  }

  // Responses
  const ra = new Map(a.responses.map((r) => [r.statusCode, r]));
  const rb = new Map(b.responses.map((r) => [r.statusCode, r]));
  for (const [status, r] of rb) {
    const old = ra.get(status);
    if (!old) {
      notes.push({ text: `Thêm response ${status}${r.description ? ` (${short(r.description, 50)})` : ""}` });
      continue;
    }
    if (old.schema != null && r.schema == null) {
      notes.push({ text: `Response ${status}: không còn trả về nội dung (body)`, breaking: true });
      continue;
    }
    if (old.schema == null && r.schema != null) {
      notes.push({ text: `Response ${status}: có thêm nội dung trả về (body)` });
      continue;
    }
    const sub: ChangeNote[] = [];
    diffSchema(old.schema, r.schema, "", "response", sub);
    for (const n of sub) notes.push({ ...n, text: `Response ${status}: ${lowerFirst(n.text)}` });
  }
  for (const [status] of ra) if (!rb.has(status)) notes.push({ text: `Bỏ response ${status}` });

  const changed = stableStringify(a) !== stableStringify(b);
  if (changed && notes.length === 0) notes.push({ text: "Cập nhật ví dụ / chi tiết nhỏ trong tài liệu" });
  const capped = notes.slice(0, MAX_NOTES);
  return { notes: capped, breaking: capped.some((n) => n.breaking) };
}

function lowerFirst(s: string): string {
  return s.startsWith("`") ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

/** Natural order for version labels: "1.10.0" after "1.9.0", an optional leading "v" is ignored. */
export function compareVersions(a: string, b: string): number {
  return a.replace(/^v/i, "").localeCompare(b.replace(/^v/i, ""), "en", { numeric: true });
}

/** Next free patch version: 1.0.0 → 1.0.1, 1.2 → 1.2.1, v3 → v3.1, "beta" → "beta.1". */
export function bumpVersion(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const next = (l: string): string => {
    let m = /^(v?)(\d+)\.(\d+)\.(\d+)$/i.exec(l);
    if (m) return `${m[1]}${m[2]}.${m[3]}.${Number(m[4]) + 1}`;
    m = /^(v?)(\d+)\.(\d+)$/i.exec(l);
    if (m) return `${m[1]}${m[2]}.${m[3]}.1`;
    m = /^(.*)\.(\d+)$/.exec(l);
    if (m) return `${m[1]}.${Number(m[2]) + 1}`;
    return `${l}.1`;
  };
  let candidate = next(label);
  while (used.has(candidate)) candidate = next(candidate);
  return candidate;
}

/**
 * Version label for a changed endpoint: the file's version when this endpoint has never had it,
 * otherwise the next patch after the highest version seen, so every change gets its own version.
 */
export function pickVersion(fileLabel: string, taken: (string | null | undefined)[]): string {
  const used = taken.filter((t): t is string => !!t);
  const highest = [...used, fileLabel].sort(compareVersions).at(-1)!;
  // The file's label is used only when it is new AND newer than every version this endpoint already had.
  if (!used.includes(fileLabel) && highest === fileLabel) return fileLabel;
  return bumpVersion(highest, used);
}
