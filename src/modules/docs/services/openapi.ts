import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import SwaggerParser from "@apidevtools/swagger-parser";
import YAML from "yaml";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { audit } from "@/core/audit";
import { slugify } from "@/core/slug";
import { formatMb, maxImportBytes, maxImportEndpoints } from "@/modules/docs/lib/import-limits";
import { diffEndpoint, normalizeContent, pickVersion, sameContent, type ChangeNote, type EndpointContent } from "@/modules/docs/lib/endpoint-diff";
import { Prisma, type HttpMethod, type ParamLocation } from "@/generated/prisma/client";

/**
 * Turns an uploaded file into text. The import form gzips files in the browser (so big files fit through
 * the ~4.5MB request limit of hosting platforms); gzip is recognised by its magic bytes, plain files still work.
 * Decompression stops at the configured size, so a small "zip bomb" can not blow up memory.
 */
export function decodeUpload(buf: Buffer): string {
  const max = maxImportBytes();
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      return gunzipSync(buf, { maxOutputLength: max + 1 }).toString("utf8");
    } catch (e) {
      if ((e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw new AppError("VALIDATION", `File vượt quá ${formatMb(max)}`);
      throw new AppError("VALIDATION", "Không đọc được file nén (gzip)");
    }
  }
  return buf.toString("utf8");
}
const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;
const LOCATIONS: Record<string, ParamLocation> = { path: "PATH", query: "QUERY", header: "HEADER", cookie: "COOKIE" };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/** Parses JSON/YAML text into a plain object, enforcing size limits. */
export function parseSpecText(text: string, filename: string): { doc: Json; format: "json" | "yaml" } {
  const max = maxImportBytes();
  if (Buffer.byteLength(text) > max) throw new AppError("VALIDATION", `File vượt quá ${formatMb(max)}`);
  const isJson = filename.toLowerCase().endsWith(".json") || text.trimStart().startsWith("{");
  let doc: unknown;
  try {
    // maxAliasCount stops YAML "billion laughs" style expansion.
    doc = isJson ? JSON.parse(text) : YAML.parse(text, { maxAliasCount: 50 });
  } catch {
    throw new AppError("VALIDATION", "Không đọc được file: JSON/YAML không hợp lệ");
  }
  if (!isObj(doc)) throw new AppError("VALIDATION", "Nội dung OpenAPI phải là một object");
  return { doc, format: isJson ? "json" : "yaml" };
}

export type ParsedOperation = {
  method: HttpMethod;
  path: string;
  operationId?: string;
  summary: string;
  description?: string;
  tags: string[];
  deprecated: boolean;
  authRequired: boolean;
  authScheme?: string;
  scopes: string[];
  parameters: { location: ParamLocation; name: string; required: boolean; type: string; description?: string; example?: string; schema?: unknown }[];
  requestContentType?: string;
  requestBodySchema?: unknown;
  requestBodyExample?: unknown;
  responses: { statusCode: number; description?: string; contentType?: string; schema?: unknown; example?: unknown }[];
  /** `x-version` of the operation, else of its first tag (top-level `tags[]`); undefined = use `info.version`. */
  version?: string;
  /** `x-removed: true` – the endpoint was taken out of service but stays documented so clients know. */
  removed: boolean;
  /** `x-changes: [...]` – hand-written change notes shown next to the detected ones. */
  changes: string[];
};

export type ParsedSpec = {
  title: string;
  version: string;
  servers: { url: string; description?: string }[];
  operations: ParsedOperation[];
  schemas: { name: string; schema: unknown; description?: string }[];
};

/**
 * Validates and normalises an OpenAPI 3.x / Swagger 2 document.
 * External $refs are disabled so a malicious spec cannot read local files or
 * make the server fetch arbitrary URLs.
 */
export async function parseOpenApi(doc: Json): Promise<ParsedSpec> {
  const version = String(doc.openapi ?? doc.swagger ?? "");
  if (!/^(3\.[01]|2\.0)/.test(version)) throw new AppError("VALIDATION", "Chỉ hỗ trợ OpenAPI 3.0/3.1 hoặc Swagger 2.0");
  const opts = { resolve: { external: false, file: false, http: false } } as const;
  assertLocalRefsOnly(doc);

  let validated: Json;
  try {
    validated = (await SwaggerParser.validate(structuredClone(doc) as never, { ...opts, validate: { schema: true, spec: true } } as never)) as unknown as Json;
  } catch (e) {
    throw new AppError("VALIDATION", `OpenAPI không hợp lệ: ${(e as Error).message.split("\n")[0]}`);
  }
  const deref = (await SwaggerParser.dereference(structuredClone(validated) as never, {
    ...opts,
    dereference: { circular: "ignore" },
  } as never)) as unknown as Json;

  const info = isObj(deref.info) ? deref.info : {};
  const paths = isObj(deref.paths) ? deref.paths : {};
  const security = Array.isArray(deref.security) ? deref.security : [];
  const isV2 = version.startsWith("2.");
  const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  // YAML reads `x-version: 1.1` as a number, so accept numbers too.
  const label = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : typeof v === "number" ? String(v) : undefined);
  const tagVersion = new Map<string, string>();
  for (const t of Array.isArray(deref.tags) ? deref.tags.filter(isObj) : []) {
    const v = label(t["x-version"]);
    if (typeof t.name === "string" && v) tagVersion.set(t.name, v);
  }
  const operations: ParsedOperation[] = [];

  for (const [path, item] of Object.entries(paths)) {
    if (!isObj(item) || !path.startsWith("/")) continue;
    const shared = Array.isArray(item.parameters) ? item.parameters : [];
    for (const m of METHODS) {
      const op = item[m];
      if (!isObj(op)) continue;
      const params = [...shared, ...(Array.isArray(op.parameters) ? op.parameters : [])].filter(isObj);
      const sec = (Array.isArray(op.security) ? op.security : security).filter(isObj);
      const firstSec = sec[0] ? Object.entries(sec[0])[0] : undefined;

      let requestContentType: string | undefined;
      let requestBodySchema: unknown;
      let requestBodyExample: unknown;
      if (isObj(op.requestBody) && isObj(op.requestBody.content)) {
        const [ct, media] = Object.entries(op.requestBody.content)[0] ?? [];
        if (ct && isObj(media)) {
          requestContentType = ct;
          requestBodySchema = media.schema;
          requestBodyExample = media.example ?? (isObj(media.examples) ? firstExample(media.examples) : undefined);
        }
      }

      // Swagger 2.0 has no requestBody: the body is a `in: body` parameter, forms are `in: formData` parameters.
      const produces = strList(op.produces).length ? strList(op.produces) : strList(deref.produces);
      if (isV2) {
        const consumes = strList(op.consumes).length ? strList(op.consumes) : strList(deref.consumes);
        const bodyParam = params.find((p) => p.in === "body");
        const formParams = params.filter((p) => p.in === "formData" && typeof p.name === "string");
        if (bodyParam) {
          requestContentType = consumes[0] ?? "application/json";
          requestBodySchema = bodyParam.schema;
          requestBodyExample = (isObj(bodyParam.schema) ? bodyParam.schema.example : undefined) ?? bodyParam["x-example"];
        } else if (formParams.length) {
          const hasFile = formParams.some((p) => p.type === "file");
          requestContentType = hasFile ? "multipart/form-data" : (consumes[0] ?? "application/x-www-form-urlencoded");
          requestBodySchema = {
            type: "object",
            required: formParams.filter((p) => p.required === true).map((p) => p.name as string),
            properties: Object.fromEntries(
              formParams.map((p) => [
                p.name as string,
                {
                  type: p.type === "file" ? "string" : (p.type ?? "string"),
                  ...(p.type === "file" ? { format: "binary" } : {}),
                  ...(typeof p.description === "string" ? { description: p.description } : {}),
                },
              ]),
            ),
          };
        }
      }

      const responses: ParsedOperation["responses"] = [];
      if (isObj(op.responses)) {
        for (const [code, r] of Object.entries(op.responses)) {
          const statusCode = Number(code);
          if (!Number.isInteger(statusCode) || !isObj(r)) continue;
          const [ct, media] = isObj(r.content) ? (Object.entries(r.content)[0] ?? []) : [];
          const mediaObj = isObj(media) ? media : undefined;
          const v2Example = isObj(r.examples) ? Object.values(r.examples)[0] : undefined;
          responses.push({
            statusCode,
            description: typeof r.description === "string" ? r.description : undefined,
            contentType: ct ?? (r.schema !== undefined ? (produces[0] ?? "application/json") : undefined),
            schema: mediaObj?.schema ?? r.schema,
            example: mediaObj?.example ?? (mediaObj && isObj(mediaObj.examples) ? firstExample(mediaObj.examples) : v2Example),
          });
        }
      }

      const tags = Array.isArray(op.tags) ? op.tags.filter((t): t is string => typeof t === "string") : [];
      operations.push({
        method: m.toUpperCase() as HttpMethod,
        path,
        operationId: typeof op.operationId === "string" ? op.operationId : undefined,
        summary: String(op.summary ?? op.operationId ?? `${m.toUpperCase()} ${path}`).slice(0, 200),
        description: typeof op.description === "string" ? op.description : undefined,
        tags,
        version: label(op["x-version"]) ?? (tags[0] ? tagVersion.get(tags[0]) : undefined),
        removed: op["x-removed"] === true,
        changes: (Array.isArray(op["x-changes"]) ? op["x-changes"] : typeof op["x-changes"] === "string" ? [op["x-changes"]] : [])
          .filter((c): c is string => typeof c === "string" && c.trim() !== "")
          .slice(0, 30)
          .map((c) => c.trim().slice(0, 300)),
        deprecated: op.deprecated === true,
        authRequired: sec.length > 0,
        authScheme: firstSec?.[0],
        scopes: Array.isArray(firstSec?.[1]) ? (firstSec![1] as string[]) : [],
        parameters: params
          .filter((p) => typeof p.name === "string" && typeof p.in === "string" && p.in in LOCATIONS)
          .map((p) => {
            const schema = isObj(p.schema) ? p.schema : undefined;
            return {
              location: LOCATIONS[p.in as string],
              name: p.name as string,
              required: p.required === true || p.in === "path",
              type: String(schema?.type ?? p.type ?? "string"),
              description: typeof p.description === "string" ? p.description : undefined,
              example: p.example !== undefined ? String(p.example) : p["x-example"] !== undefined ? String(p["x-example"]) : undefined,
              schema,
            };
          }),
        requestContentType,
        requestBodySchema,
        requestBodyExample,
        responses,
      });
    }
  }

  const comps = isObj(deref.components) && isObj(deref.components.schemas) ? deref.components.schemas : isObj(deref.definitions) ? deref.definitions : {};
  const servers = Array.isArray(deref.servers)
    ? deref.servers.filter(isObj).filter((s) => typeof s.url === "string").map((s) => ({ url: s.url as string, description: typeof s.description === "string" ? s.description : undefined }))
    : typeof deref.host === "string"
      ? [{ url: `${Array.isArray(deref.schemes) ? deref.schemes[0] : "https"}://${deref.host}${deref.basePath ?? ""}` }]
      : [];

  if (!operations.length) throw new AppError("VALIDATION", "Tài liệu không chứa endpoint nào");
  const maxOps = maxImportEndpoints();
  if (operations.length > maxOps) throw new AppError("VALIDATION", `Quá nhiều endpoint (tối đa ${maxOps} mỗi file)`);

  return {
    title: String(info.title ?? "API"),
    version: String(info.version ?? "1.0.0"),
    servers,
    operations,
    schemas: Object.entries(comps).filter(([, s]) => isObj(s)).map(([name, schema]) => ({ name, schema, description: isObj(schema) && typeof schema.description === "string" ? schema.description : undefined })),
  };
}

/** Rejects any $ref that points outside the document (files, URLs) and bounds the traversal size. */
function assertLocalRefsOnly(root: unknown) {
  const stack: unknown[] = [root];
  let visited = 0;
  // ~1 node per 8 bytes is far more than real specs use; the bound only stops pathological documents.
  const maxNodes = Math.max(500_000, Math.ceil(maxImportBytes() / 8));
  while (stack.length) {
    const node = stack.pop();
    if (++visited > maxNodes) throw new AppError("VALIDATION", "Tài liệu OpenAPI quá phức tạp");
    if (Array.isArray(node)) stack.push(...node);
    else if (isObj(node)) {
      const ref = node.$ref;
      if (typeof ref === "string" && !ref.startsWith("#/")) {
        throw new AppError("VALIDATION", `Không hỗ trợ $ref ngoài tài liệu: ${ref.slice(0, 80)}`);
      }
      stack.push(...Object.values(node));
    }
  }
}

function firstExample(examples: Json): unknown {
  const first = Object.values(examples)[0];
  return isObj(first) ? first.value : undefined;
}

/**
 * replace      – wipe the version first, then load the file (old behaviour)
 * merge_update – keep everything; add new endpoints and refresh the ones that match by method + path
 * merge_skip   – keep everything; only add endpoints / schemas that do not exist yet
 */
export const IMPORT_MODES = ["replace", "merge_update", "merge_skip"] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

/** One endpoint the import added or changed, listed in the result so the person importing sees it at once. */
export type ImportChange = { method: string; path: string; title: string; kind: "NEW" | "UPDATED" | "DEPRECATED" | "REMOVED"; version: string; breaking: boolean; notes: string[] };

export type ImportResult = {
  mode: ImportMode;
  groups: number;
  endpoints: number;
  created: number;
  /** endpoints whose content changed: each one got a new version, the previous one is archived */
  updated: number;
  /** endpoints found in the file with exactly the same content: left alone */
  unchanged: number;
  skipped: number;
  breaking: number;
  deprecated: number;
  removed: number;
  schemas: number;
  servers: number;
  changes: ImportChange[];
  /** true = this import was the base documentation (nothing marked "Mới") */
  firstLoad: boolean;
};

const MAX_LISTED_CHANGES = 200;

type DbEndpointContent = {
  summary: string; description: string | null; authRequired: boolean; authScheme: string | null; requiredScopes: Prisma.JsonValue; deprecated: boolean;
  requestContentType: string | null; requestBodySchema: Prisma.JsonValue; requestBodyExample: Prisma.JsonValue;
  parameters: { location: string; name: string; required: boolean; type: string; description: string | null; example: string | null; schema: Prisma.JsonValue }[];
  responses: { statusCode: number; description: string | null; contentType: string | null; schema: Prisma.JsonValue; example: Prisma.JsonValue }[];
};

function contentFromDb(e: DbEndpointContent): EndpointContent {
  return normalizeContent({
    summary: e.summary, description: e.description, authRequired: e.authRequired, authScheme: e.authScheme,
    requiredScopes: Array.isArray(e.requiredScopes) ? e.requiredScopes.filter((s): s is string => typeof s === "string") : [],
    deprecated: e.deprecated, requestContentType: e.requestContentType, requestBodySchema: e.requestBodySchema, requestBodyExample: e.requestBodyExample,
    parameters: e.parameters.map((p) => ({ location: p.location, name: p.name, required: p.required, type: p.type, description: p.description, example: p.example, schema: p.schema })),
    responses: e.responses.map((r) => ({ statusCode: r.statusCode, description: r.description, contentType: r.contentType, schema: r.schema, example: r.example })),
  });
}

/** What the database knows about an endpoint that matches an operation of the file (same METHOD + PATH). */
export type ExistingState = { content: EndpointContent; versionLabel: string | null; pastLabels: (string | null)[]; changeKind: string };

export type ImportPlan =
  | { action: "unchanged"; baseline: string | null }
  | { action: "update"; kind: "UPDATED" | "DEPRECATED" | "REMOVED"; version: string; notes: ChangeNote[]; breaking: boolean }
  | { action: "create"; kind: "INITIAL" | "NEW" | "REMOVED"; version: string; notes: ChangeNote[] };

/**
 * Decides what an import does with one operation. Pure, so the rules are unit-tested without a database
 * (see version-samples.test.ts, which replays the MAU-PHIEN-BAN-* sample files).
 */
export function planChange(existing: ExistingState | undefined, op: ParsedOperation, fileVersion: string, firstLoad: boolean): ImportPlan {
  const manual: ChangeNote[] = op.changes.map((text) => ({ text }));
  if (!existing) return { action: "create", kind: op.removed ? "REMOVED" : firstLoad ? "INITIAL" : "NEW", version: fileVersion, notes: manual };

  const after = contentFromOp(op);
  const becomesRemoved = op.removed && existing.changeKind !== "REMOVED";
  const restored = !op.removed && existing.changeKind === "REMOVED";
  if (sameContent(existing.content, after) && !becomesRemoved && !restored) {
    // Same contract: nothing to show. Endpoints loaded before versions existed get the file's version as a baseline.
    return { action: "unchanged", baseline: existing.versionLabel ? null : fileVersion };
  }
  const diff = diffEndpoint(existing.content, after);
  const status: ChangeNote[] = becomesRemoved
    ? [{ text: "Endpoint đã bị gỡ: ngừng gọi API này", breaking: true }]
    : restored
      ? [{ text: "Endpoint được dùng lại (trước đó đã gỡ)" }]
      : [];
  const notes = [...status, ...manual, ...diff.notes];
  return {
    action: "update",
    kind: op.removed ? "REMOVED" : !existing.content.deprecated && after.deprecated ? "DEPRECATED" : "UPDATED",
    version: pickVersion(fileVersion, [existing.versionLabel, ...existing.pastLabels]),
    notes,
    breaking: becomesRemoved || diff.breaking,
  };
}

export function contentFromOp(op: ParsedOperation): EndpointContent {
  // Through JSON once, exactly like the values written to the database, so both sides compare equal.
  return normalizeContent({
    summary: op.summary, description: op.description ?? null, authRequired: op.authRequired, authScheme: op.authScheme ?? null, requiredScopes: op.scopes,
    deprecated: op.deprecated, requestContentType: op.requestContentType ?? null,
    requestBodySchema: toJson(op.requestBodySchema) ?? null, requestBodyExample: toJson(op.requestBodyExample) ?? null,
    parameters: op.parameters.map((p) => ({ location: p.location, name: p.name, required: p.required, type: p.type, description: p.description ?? null, example: p.example ?? null, schema: toJson(p.schema) ?? null })),
    responses: op.responses.map((r) => ({ statusCode: r.statusCode, description: r.description ?? null, contentType: r.contentType ?? null, schema: toJson(r.schema) ?? null, example: toJson(r.example) ?? null })),
  });
}

export async function importIntoVersion(opts: {
  spaceId: string;
  versionId: string;
  userId: string;
  filename: string;
  text: string;
  mode?: ImportMode;
  /** Put every operation of the file into this existing group of the version, ignoring the file's tags. */
  groupId?: string;
  /** Set by the import form for the 2nd, 3rd… file of a batch whose first file was a first load. */
  continueFirstLoad?: boolean;
}): Promise<ImportResult> {
  const mode: ImportMode = opts.mode ?? (opts.groupId ? "merge_update" : "replace");
  if (opts.groupId && mode === "replace") throw new AppError("VALIDATION", "Import vào một nhóm không dùng chế độ thay thế toàn bộ");
  const sha256 = createHash("sha256").update(opts.text).digest("hex");
  const size = Buffer.byteLength(opts.text);
  let format = "json";
  try {
    const { doc, format: f } = parseSpecText(opts.text, opts.filename);
    format = f;
    const spec = await parseOpenApi(doc);

    const result = await db.$transaction(
      async (tx) => {
        if (mode === "replace") {
          await tx.apiGroup.deleteMany({ where: { versionId: opts.versionId } });
          await tx.apiSchema.deleteMany({ where: { versionId: opts.versionId } });
        }

        // What already exists in this version (empty after a replace).
        const existingGroups = await tx.apiGroup.findMany({ where: { versionId: opts.versionId }, select: { id: true, slug: true, position: true } });
        const groupBySlug = new Map(existingGroups.map((g) => [g.slug, g]));
        let nextGroupPosition = existingGroups.reduce((m, g) => Math.max(m, g.position + 1), 0);
        // Importing into one group only looks at (and only touches) that group's endpoints,
        // so endpoints with the same method + path in other groups are left alone.
        const existingEndpoints = await tx.endpoint.findMany({
          where: opts.groupId ? { groupId: opts.groupId, group: { versionId: opts.versionId } } : { group: { versionId: opts.versionId } },
          include: { parameters: true, responses: true, revisions: { select: { versionLabel: true } } },
          orderBy: { createdAt: "asc" },
        });
        type Existing = (typeof existingEndpoints)[number];
        const endpointByKey = new Map<string, Existing>();
        for (const e of existingEndpoints) if (!endpointByKey.has(`${e.method} ${e.path}`)) endpointByKey.set(`${e.method} ${e.path}`, e);

        // First load = the base documentation: nothing in it is "new". That is a replace, an import into an empty
        // API version, or the next files of a multi-file batch that started on an empty version. Any later import
        // marks added endpoints as new, even a minute later.
        const firstLoad =
          mode === "replace" ||
          opts.continueFirstLoad === true ||
          !(await tx.endpoint.findFirst({ where: { group: { versionId: opts.versionId } }, select: { id: true } }));
        const now = new Date();

        const byTag = new Map<string, ParsedOperation[]>();
        const fixedGroup = opts.groupId ? existingGroups.find((g) => g.id === opts.groupId) : undefined;
        if (opts.groupId && !fixedGroup) throw new AppError("NOT_FOUND", "Không tìm thấy nhóm trong phiên bản này");
        for (const op of spec.operations) {
          const tag = fixedGroup ? `\u0000${fixedGroup.id}` : (op.tags[0] ?? "general");
          byTag.set(tag, [...(byTag.get(tag) ?? []), op]);
        }

        let created = 0;
        let updated = 0;
        let unchanged = 0;
        let skipped = 0;
        let breakingCount = 0;
        let deprecatedCount = 0;
        let removedCount = 0;
        const touchedGroups = new Set<string>();
        const changes: ImportChange[] = [];
        const listChange = (c: ImportChange) => {
          if (changes.length < MAX_LISTED_CHANGES) changes.push(c);
        };

        for (const [tag, ops] of byTag) {
          const slug = fixedGroup ? fixedGroup.slug : slugify(tag) || "group";
          // The module (group) is created only when a new endpoint needs it: endpoints that already exist stay in
          // the module they are in, so a file that only changes existing endpoints never leaves an empty group behind.
          let group: { id: string; slug: string; position: number } | undefined = fixedGroup ?? groupBySlug.get(slug);
          let used: Set<string> | null = null;
          let pos = 0;
          const target = async () => {
            if (!group) {
              group = await tx.apiGroup.create({
                data: { versionId: opts.versionId, slug, title: tag === "general" ? "General" : tag, position: nextGroupPosition++ },
                select: { id: true, slug: true, position: true },
              });
              groupBySlug.set(slug, group);
            }
            if (!used) {
              const inGroup = await tx.endpoint.findMany({ where: { groupId: group.id }, select: { slug: true, position: true } });
              used = new Set(inGroup.map((e) => e.slug));
              pos = inGroup.reduce((m, e) => Math.max(m, e.position + 1), 0);
            }
            return { group, used };
          };

          for (const op of ops) {
            const fields = {
              operationId: op.operationId,
              summary: op.summary,
              description: op.description,
              authRequired: op.authRequired,
              authScheme: op.authScheme,
              requiredScopes: op.scopes,
              tags: op.tags,
              deprecated: op.deprecated,
              requestContentType: op.requestContentType,
              requestBodySchema: toJson(op.requestBodySchema),
              requestBodyExample: toJson(op.requestBodyExample),
            };
            const params = dedupe(op.parameters, (p) => `${p.location}:${p.name}`).map((p, position) => ({
              location: p.location, name: p.name, required: p.required, type: p.type, description: p.description, example: p.example, schema: toJson(p.schema), position,
            }));
            const responses = dedupe(op.responses, (r) => String(r.statusCode)).map((r) => ({
              statusCode: r.statusCode, description: r.description, contentType: r.contentType, schema: toJson(r.schema), example: toJson(r.example),
            }));

            const fileVersion = op.version ?? spec.version;
            const title = op.summary;
            const existing = endpointByKey.get(`${op.method} ${op.path}`);
            if (existing && mode !== "merge_update") {
              skipped++;
              continue;
            }
            const before = existing ? contentFromDb(existing) : null;
            const plan = planChange(
              existing && before ? { content: before, versionLabel: existing.versionLabel, pastLabels: existing.revisions.map((r) => r.versionLabel), changeKind: existing.changeKind } : undefined,
              op,
              fileVersion,
              firstLoad,
            );
            if (existing && plan.action === "unchanged") {
              if (plan.baseline) await tx.endpoint.update({ where: { id: existing.id }, data: { versionLabel: plan.baseline } });
              unchanged++;
              continue;
            }
            if (existing && before && plan.action === "update") {
              const { kind, version, notes, breaking } = plan;
              // Keep the previous version readable, then overwrite the endpoint with the file's content.
              // Slug, group, position, visibility and hand-written code samples stay as they are.
              await tx.endpointRevision.create({
                data: {
                  endpointId: existing.id,
                  revision: existing.revision,
                  versionLabel: existing.versionLabel,
                  changeKind: existing.changeKind,
                  breaking: existing.breaking,
                  changeNotes: existing.changeNotes ?? Prisma.DbNull,
                  snapshot: toJson(before) ?? {},
                  changedAt: existing.changedAt ?? existing.createdAt,
                },
              });
              await tx.endpoint.update({
                where: { id: existing.id },
                data: {
                  ...fields,
                  requestBodySchema: fields.requestBodySchema ?? Prisma.DbNull,
                  requestBodyExample: fields.requestBodyExample ?? Prisma.DbNull,
                  parameters: { deleteMany: {}, create: params },
                  responses: { deleteMany: {}, create: responses },
                  versionLabel: version,
                  revision: existing.revision + 1,
                  changeKind: kind,
                  breaking,
                  changeNotes: toJson(notes) ?? Prisma.DbNull,
                  changedAt: now,
                },
              });
              touchedGroups.add(existing.groupId);
              updated++;
              if (breaking) breakingCount++;
              if (kind === "DEPRECATED") deprecatedCount++;
              if (kind === "REMOVED") removedCount++;
              listChange({ method: op.method, path: op.path, title, kind, version, breaking, notes: notes.slice(0, 8).map((n) => n.text) });
              continue;
            }

            if (plan.action !== "create") continue; // unreachable: an existing endpoint was handled above
            const { kind, notes: manualNotes } = plan;
            const t = await target();
            const epSlug = uniqueSlug(slugify(op.operationId ?? `${op.method}-${op.path}`) || "endpoint", t.used);
            const row = await tx.endpoint.create({
              data: {
                groupId: t.group.id, slug: epSlug, method: op.method, path: op.path, position: pos++, ...fields, parameters: { create: params }, responses: { create: responses },
                versionLabel: fileVersion, changeKind: kind, changedAt: now, changeNotes: manualNotes.length ? (toJson(manualNotes) ?? Prisma.DbNull) : Prisma.DbNull,
              },
              include: { parameters: true, responses: true, revisions: { select: { versionLabel: true } } },
            });
            endpointByKey.set(`${op.method} ${op.path}`, row);
            touchedGroups.add(t.group.id);
            created++;
            if (kind === "REMOVED") removedCount++;
            if (kind !== "INITIAL") listChange({ method: op.method, path: op.path, title, kind, version: fileVersion, breaking: false, notes: manualNotes.map((n) => n.text) });
          }
        }

        let schemaCount = 0;
        for (const s of spec.schemas) {
          const name = s.name.slice(0, 190);
          const data = { description: s.description, schema: toJson(s.schema) ?? {} };
          // Schemas are shared by the whole version: a group import only adds missing ones, never rewrites existing ones.
          if (mode === "merge_skip" || opts.groupId) {
            const exists = await tx.apiSchema.findUnique({ where: { versionId_name: { versionId: opts.versionId, name } }, select: { id: true } });
            if (exists) continue;
          }
          await tx.apiSchema.upsert({ where: { versionId_name: { versionId: opts.versionId, name } }, create: { versionId: opts.versionId, name, ...data }, update: data });
          schemaCount++;
        }

        let servers = 0;
        for (const s of spec.servers.slice(0, 20)) {
          if (!/^https?:\/\//i.test(s.url)) continue;
          await tx.apiServer.upsert({
            where: { spaceId_url: { spaceId: opts.spaceId, url: s.url } },
            create: { spaceId: opts.spaceId, url: s.url, description: s.description },
            update: {},
          });
          servers++;
        }

        const summary: ImportResult = {
          mode, groups: touchedGroups.size, endpoints: created + updated, created, updated, unchanged, skipped,
          breaking: breakingCount, deprecated: deprecatedCount, removed: removedCount, schemas: schemaCount, servers, changes, firstLoad,
        };
        await tx.openApiImport.create({
          data: { spaceId: opts.spaceId, versionId: opts.versionId, userId: opts.userId, filename: opts.filename.slice(0, 200), format, size, sha256, status: "SUCCESS", summary },
        });
        await audit(opts.userId, "openapi.import", "ApiVersion", opts.versionId, summary, tx);
        return summary;
      },
      { timeout: 60_000 },
    );
    return result;
  } catch (e) {
    await db.openApiImport.create({
      data: {
        spaceId: opts.spaceId, versionId: opts.versionId, userId: opts.userId, filename: opts.filename.slice(0, 200),
        format, size, sha256, status: "FAILED", error: (e as Error).message.slice(0, 1000),
      },
    });
    throw e;
  }
}

function uniqueSlug(base: string, used: Set<string>) {
  let s = base.slice(0, 70);
  for (let i = 2; used.has(s); i++) s = `${base.slice(0, 66)}-${i}`;
  used.add(s);
  return s;
}

function dedupe<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(key(i)) ? false : (seen.add(key(i)), true)));
}

function toJson(v: unknown): Prisma.InputJsonValue | undefined {
  if (v === undefined || v === null) return undefined;
  try {
    return JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
  } catch {
    return undefined;
  }
}

/** Builds an OpenAPI 3.0 document from the structured data of a version. */
export async function exportVersion(versionId: string): Promise<Json> {
  const version = await db.apiVersion.findUnique({
    where: { id: versionId },
    include: {
      space: { include: { servers: true } },
      schemas: true,
      groups: { orderBy: { position: "asc" }, include: { endpoints: { where: { published: true }, orderBy: { position: "asc" }, include: { parameters: { orderBy: { position: "asc" } }, responses: true } } } },
    },
  });
  if (!version) throw new AppError("NOT_FOUND", "Không tìm thấy phiên bản API");

  const paths: Record<string, Json> = {};
  for (const g of version.groups) {
    for (const e of g.endpoints) {
      const op: Json = {
        operationId: e.operationId ?? e.slug,
        summary: e.summary,
        ...(e.description ? { description: e.description } : {}),
        tags: [g.title],
        ...(e.deprecated ? { deprecated: true } : {}),
        ...(e.authRequired ? { security: [{ [e.authScheme ?? "bearerAuth"]: Array.isArray(e.requiredScopes) ? e.requiredScopes : [] }] } : {}),
        parameters: e.parameters.map((p) => ({
          name: p.name,
          in: p.location.toLowerCase(),
          required: p.required || p.location === "PATH",
          ...(p.description ? { description: p.description } : {}),
          schema: p.schema ?? { type: p.type },
          ...(p.example ? { example: p.example } : {}),
        })),
        responses: Object.fromEntries(
          (e.responses.length ? e.responses : [{ statusCode: 200, description: "OK", contentType: null, schema: null, example: null }]).map((r) => [
            String(r.statusCode),
            {
              description: r.description ?? "",
              ...(r.schema || r.example
                ? { content: { [r.contentType ?? "application/json"]: { ...(r.schema ? { schema: r.schema } : {}), ...(r.example ? { example: r.example } : {}) } } }
                : {}),
            },
          ]),
        ),
      };
      if (e.requestBodySchema || e.requestBodyExample) {
        op.requestBody = {
          content: { [e.requestContentType ?? "application/json"]: { ...(e.requestBodySchema ? { schema: e.requestBodySchema } : {}), ...(e.requestBodyExample ? { example: e.requestBodyExample } : {}) } },
        };
      }
      (paths[e.path] ??= {})[e.method.toLowerCase()] = op;
    }
  }
  return {
    openapi: "3.0.3",
    info: { title: version.title ?? version.space.title, version: version.label },
    servers: version.space.servers.map((s) => ({ url: s.url, ...(s.description ? { description: s.description } : {}) })),
    paths,
    components: {
      schemas: Object.fromEntries(version.schemas.map((s) => [s.name, s.schema])),
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
    },
  };
}

export function toYaml(doc: Json): string {
  return YAML.stringify(doc);
}
