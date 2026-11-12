import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { createDocument, deleteDocument, getNavTree, getPublishedDocument, listVersions, restoreVersion, updateDocument } from "@/modules/docs/services/documents";
import type { DocStatus } from "@/generated/prisma/client";
import { search } from "@/modules/docs/services/search";
import { exportVersion, importIntoVersion, parseSpecText, toYaml } from "@/modules/docs/services/openapi";
import { maxImportBytes } from "@/modules/docs/lib/import-limits";
import { isPrivateIp, runTryIt } from "@/modules/docs/services/try-it";
import { saveEndpoint, getGroupDetail } from "@/modules/docs/services/api-reference";
import type { DocumentInput, EndpointInput } from "@/modules/docs/lib/validation";

const tag = `it${Date.now().toString(36)}`;
let spaceId = "";
let userId = "";
let versionId = "";
const setDocumentStatus = (id: string, status: DocStatus) => db.document.update({ where: { id }, data: { status } });

const docInput = (over: Partial<DocumentInput> = {}): DocumentInput => ({
  spaceId, categoryId: null, title: "Alpha", slug: `alpha-${tag}`, summary: null, content: "# Alpha\n\nfirst body", tags: ["zeta-tag"],
  seoTitle: null, seoDescription: null, canonicalUrl: null, ogImage: null, position: 0, note: null, ...over,
});

beforeAll(async () => {
  const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "IT", passwordHash: "x" } });
  userId = user.id;
  const space = await db.space.create({ data: { slug: tag, title: "IT space" } });
  spaceId = space.id;
  const v = await db.apiVersion.create({ data: { spaceId, label: "v1", isDefault: true } });
  versionId = v.id;
});

afterAll(async () => {
  await db.space.delete({ where: { id: spaceId } }).catch(() => {});
  await db.user.delete({ where: { id: userId } }).catch(() => {});
  await db.$disconnect();
});

describe("documents: versioning and lifecycle", () => {
  it("creates v1, bumps the version on content change only, and restores old content as a new version", async () => {
    const doc = await createDocument(docInput(), userId);
    expect(doc.currentVersion).toBe(1);

    const same = await updateDocument(doc.id, docInput({ position: 5 }), userId);
    expect(same.currentVersion).toBe(1); // metadata only → no new snapshot

    const changed = await updateDocument(doc.id, docInput({ content: "# Alpha\n\nsecond body", note: "edit" }), userId);
    expect(changed.currentVersion).toBe(2);

    const restored = await restoreVersion(doc.id, 1, userId);
    expect(restored).toBe(3);
    const after = await db.document.findUniqueOrThrow({ where: { id: doc.id } });
    expect(after.content).toContain("first body");
    const versions = await listVersions(doc.id);
    expect(versions.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(versions[0].note).toContain("Khôi phục");
  });

  it("rejects a duplicate slug within a space with CONFLICT", async () => {
    await expect(createDocument(docInput(), userId)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("only exposes published documents publicly and removes archived ones from navigation", async () => {
    const doc = await db.document.findUniqueOrThrow({ where: { spaceId_slug: { spaceId, slug: `alpha-${tag}` } } });
    expect(await getPublishedDocument(spaceId, doc.slug)).toBeNull(); // still a draft
    expect(await getPublishedDocument(spaceId, doc.slug, true)).not.toBeNull();
    expect((await getNavTree(spaceId)).length).toBe(0);

    await setDocumentStatus(doc.id, "PUBLISHED");
    expect(await getPublishedDocument(spaceId, doc.slug)).not.toBeNull();
    expect((await getNavTree(spaceId)).length).toBe(1);

    await setDocumentStatus(doc.id, "ARCHIVED");
    expect(await getPublishedDocument(spaceId, doc.slug)).toBeNull();
    expect((await getNavTree(spaceId)).length).toBe(0);
  });

  it("writes audit log entries for mutations", async () => {
    const n = await db.auditLog.count({ where: { userId, entityType: "Document" } });
    expect(n).toBeGreaterThanOrEqual(4);
  });
});

describe("search permissions", () => {
  it("hides drafts from anonymous users but shows them to staff; finds by tag", async () => {
    const draft = await createDocument(docInput({ title: "Secret draft", slug: `draft-${tag}`, content: `needle-${tag} inside`, tags: [`tagx-${tag}`] }), userId);
    const anon = await search(`needle-${tag}`, { scope: [] });
    expect(anon.docs).toHaveLength(0);
    const staff = await search(`needle-${tag}`, { scope: [spaceId] });
    expect(staff.docs.map((d) => d.id)).toContain(draft.id);
    const byTag = await search(`tagx-${tag}`, { scope: [spaceId] });
    expect(byTag.docs.map((d) => d.id)).toContain(draft.id);

    await setDocumentStatus(draft.id, "PUBLISHED");
    expect((await search(`needle-${tag}`, { scope: [] })).docs.map((d) => d.id)).toContain(draft.id);
    await deleteDocument(draft.id, userId);
  });

  it("ignores Vietnamese diacritics on both sides (title, content, endpoint summary)", async () => {
    const doc = await createDocument(docInput({ title: `Hướng dẫn đăng nhập ${tag}`, slug: `dang-nhap-${tag}`, content: `Bước sắp xếp dữ liệu ${tag}` }), userId);
    await setDocumentStatus(doc.id, "PUBLISHED");
    expect((await search(`huong dan dang nhap ${tag}`, { scope: [spaceId] })).docs.map((d) => d.id)).toContain(doc.id);
    expect((await search(`SAP XEP du lieu ${tag}`, { scope: [spaceId] })).docs.map((d) => d.id)).toContain(doc.id);
    // typing the accents still works, and a wrong accent on the query still matches (both sides are folded)
    expect((await search(`Đăng nhập ${tag}`, { scope: [spaceId] })).docs.map((d) => d.id)).toContain(doc.id);
    expect((await search(`dăng nhâp ${tag}`, { scope: [spaceId] })).docs.map((d) => d.id)).toContain(doc.id);
    await deleteDocument(doc.id, userId);
  });

  it("treats LIKE wildcards in the query literally", async () => {
    const r = await search("%%__%%", { scope: "all" });
    expect(r.docs).toHaveLength(0);
  });
});

const SPEC = `
openapi: 3.0.3
info: { title: Pets, version: 2.1.0 }
servers: [{ url: https://api.pets.test/v2, description: prod }]
components:
  schemas:
    Pet: { type: object, required: [name], properties: { name: { type: string }, tag: { type: string } } }
  securitySchemes: { bearerAuth: { type: http, scheme: bearer } }
security: [{ bearerAuth: [] }]
paths:
  /pets:
    get:
      tags: [pets]
      operationId: listPets
      summary: List pets
      parameters: [{ name: limit, in: query, schema: { type: integer } }]
      responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Pet" } } } } } }
    post:
      tags: [pets]
      operationId: createPet
      summary: Create pet
      requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/Pet" } } } }
      responses: { "201": { description: created } }
  /pets/{id}:
    delete:
      tags: [pets]
      deprecated: true
      operationId: deletePet
      summary: Delete pet
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses: { "204": { description: gone } }
`;

describe("OpenAPI import / export", () => {
  it("imports a spec into structured rows and exports an equivalent document", async () => {
    const result = await importIntoVersion({ spaceId, versionId, userId, filename: "pets.yaml", text: SPEC });
    expect(result).toMatchObject({ groups: 1, endpoints: 3, schemas: 1, servers: 1 });

    const group = await getGroupDetail(versionId, "pets");
    expect(group?.endpoints).toHaveLength(3);
    const del = group!.endpoints.find((e) => e.operationId === "deletePet")!;
    expect(del.deprecated).toBe(true);
    expect(del.parameters[0]).toMatchObject({ location: "PATH", name: "id", required: true });
    expect(group!.endpoints.find((e) => e.operationId === "createPet")!.requestBodySchema).toMatchObject({ properties: { name: { type: "string" } } });

    const out = await exportVersion(versionId);
    expect(Object.keys(out.paths as object).sort()).toEqual(["/pets", "/pets/{id}"]);
    expect(toYaml(out)).toContain("operationId: listPets");

    // Round trip: the exported document must itself be importable.
    const again = await importIntoVersion({ spaceId, versionId, userId, filename: "export.json", text: JSON.stringify(out) });
    expect(again.endpoints).toBe(3);
    expect(await db.openApiImport.count({ where: { spaceId, status: "SUCCESS" } })).toBe(2);
  });

  it("rejects invalid specs and records the failure", async () => {
    await expect(importIntoVersion({ spaceId, versionId, userId, filename: "bad.json", text: '{"openapi":"3.0.3","info":{},"paths":{}}' })).rejects.toBeInstanceOf(AppError);
    await expect(importIntoVersion({ spaceId, versionId, userId, filename: "bad.yaml", text: "::: not yaml :::\n\t-" })).rejects.toBeInstanceOf(AppError);
    expect(await db.openApiImport.count({ where: { spaceId, status: "FAILED" } })).toBe(2);
  });

  it("refuses external $refs (file and http) instead of reading them", async () => {
    const evil = JSON.stringify({
      openapi: "3.0.3", info: { title: "x", version: "1" },
      paths: { "/a": { get: { summary: "a", responses: { "200": { description: "ok", content: { "application/json": { schema: { $ref: "file:///etc/passwd" } } } } } } } },
    });
    await expect(importIntoVersion({ spaceId, versionId, userId, filename: "evil.json", text: evil })).rejects.toBeInstanceOf(AppError);
    const evil2 = evil.replace("file:///etc/passwd", "http://127.0.0.1:1/secret.json");
    await expect(importIntoVersion({ spaceId, versionId, userId, filename: "evil2.json", text: evil2 })).rejects.toBeInstanceOf(AppError);
  });

  it("enforces the file size limit", () => {
    expect(() => parseSpecText("a".repeat(maxImportBytes() + 1), "big.json")).toThrow(/20MB/);
  });

  it("keeps imported response schemas when an endpoint is edited by hand", async () => {
    await importIntoVersion({ spaceId, versionId, userId, filename: "pets.yaml", text: SPEC });
    const group = await getGroupDetail(versionId, "pets");
    const list = group!.endpoints.find((e) => e.operationId === "listPets")!;
    expect(list.responses[0].schema).toBeTruthy();
    const input: EndpointInput = {
      groupId: group!.id, slug: list.slug, method: "GET", path: list.path, summary: "List pets (edited)", description: null, authRequired: true, authScheme: "bearerAuth", requiredScopes: [], tags: [],
      deprecated: false, deprecatedNote: null, published: true, requestContentType: null, requestBodySchemaJson: null, requestBodyExampleJson: null,
      parameters: [{ location: "QUERY", name: "limit", required: false, type: "integer", description: null, example: null }],
      responses: [{ statusCode: 200, description: "ok", exampleJson: null }],
    };
    await saveEndpoint(list.id, input, userId);
    const after = (await getGroupDetail(versionId, "pets"))!.endpoints.find((e) => e.id === list.id)!;
    expect(after.summary).toBe("List pets (edited)");
    expect(after.responses[0].schema).toBeTruthy();
    expect(after.parameters[0].schema).toBeTruthy();
  });
});

const SPEC_MORE = `
openapi: 3.0.3
info: { title: Pets 2, version: 2.2.0 }
components:
  schemas:
    Pet: { type: object, required: [name, age], properties: { name: { type: string }, age: { type: integer } } }
    Owner: { type: object, properties: { id: { type: string } } }
paths:
  /pets:
    get:
      tags: [pets]
      operationId: listPets
      summary: List pets (updated)
      responses: { "200": { description: ok } }
  /pets/{id}:
    get:
      tags: [pets]
      operationId: getPet
      summary: Get one pet
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses: { "200": { description: ok } }
  /owners:
    get:
      tags: [owners]
      operationId: listOwners
      summary: List owners
      responses: { "200": { description: ok } }
`;

describe("OpenAPI import modes", () => {
  const load = async (label: string) => {
    const v = await db.apiVersion.create({ data: { spaceId, label } });
    await importIntoVersion({ spaceId, versionId: v.id, userId, filename: "pets.yaml", text: SPEC });
    return v.id;
  };
  const endpoints = (versionId: string) => db.endpoint.findMany({ where: { group: { versionId } }, include: { group: true, parameters: true } });

  it("merge_update adds new endpoints, refreshes matches by method+path, reuses groups and keeps hand edits", async () => {
    const vid = await load("m1");
    const before = await endpoints(vid);
    const list = before.find((e) => e.operationId === "listPets")!;
    // hand edits that must survive a refresh
    await db.endpoint.update({ where: { id: list.id }, data: { published: false, position: 7 } });
    await db.endpointExample.create({ data: { endpointId: list.id, language: "curl", code: "curl custom" } });
    const manual = await db.endpoint.create({ data: { groupId: list.groupId, slug: "manual-one", method: "GET", path: "/manual", summary: "Added by hand" } });

    const r = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: SPEC_MORE, mode: "merge_update" });
    expect(r).toMatchObject({ mode: "merge_update", created: 2, updated: 1, skipped: 0, endpoints: 3 });
    // A later import (even a minute later) marks added endpoints as new.
    expect(r.changes.map((c) => c.kind)).toEqual(["UPDATED", "NEW", "NEW"]);
    expect(r.firstLoad).toBe(false);

    const after = await endpoints(vid);
    expect(after).toHaveLength(before.length + 1 + 1 + 1); // + manual + getPet + listOwners
    expect(after.find((e) => e.id === manual.id)).toBeTruthy(); // untouched
    const refreshed = after.find((e) => e.id === list.id)!;
    expect(refreshed.summary).toBe("List pets (updated)");
    expect(refreshed.published).toBe(false); // visibility kept
    expect(refreshed.position).toBe(7);
    expect(refreshed.slug).toBe(list.slug);
    expect(refreshed.parameters).toHaveLength(0); // parameters follow the file
    expect(await db.endpointExample.count({ where: { endpointId: list.id } })).toBe(1); // hand-written sample kept

    const groups = await db.apiGroup.findMany({ where: { versionId: vid }, orderBy: { position: "asc" } });
    expect(groups.map((g) => g.slug)).toEqual(["pets", "owners"]); // same tag → same group; new tag → appended
    const getPet = after.find((e) => e.operationId === "getPet")!;
    expect(getPet.group.slug).toBe("pets");
    expect(getPet.position).toBeGreaterThan(7); // appended after existing ones

    const schema = await db.apiSchema.findUniqueOrThrow({ where: { versionId_name: { versionId: vid, name: "Pet" } } });
    expect(JSON.stringify(schema.schema)).toContain("age");
    expect(await db.apiSchema.count({ where: { versionId: vid } })).toBe(2);
  });

  it("merge_skip only adds what is missing and never touches existing endpoints or schemas", async () => {
    const vid = await load("m2");
    const r = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: SPEC_MORE, mode: "merge_skip" });
    expect(r).toMatchObject({ mode: "merge_skip", created: 2, updated: 0, skipped: 1 });
    const list = (await endpoints(vid)).find((e) => e.operationId === "listPets")!;
    expect(list.summary).toBe("List pets"); // unchanged
    const pet = await db.apiSchema.findUniqueOrThrow({ where: { versionId_name: { versionId: vid, name: "Pet" } } });
    expect(JSON.stringify(pet.schema)).not.toContain("age");
    expect(await db.apiSchema.count({ where: { versionId: vid } })).toBe(2); // Owner added
  });

  it("importing the same file again in merge mode is idempotent (no duplicates)", async () => {
    const vid = await load("m3");
    await importIntoVersion({ spaceId, versionId: vid, userId, filename: "again.yaml", text: SPEC, mode: "merge_update" });
    const r = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "again.yaml", text: SPEC, mode: "merge_update" });
    expect(r).toMatchObject({ created: 0, updated: 0, unchanged: 3 });
    expect(await endpoints(vid)).toHaveLength(3);
    expect(await db.apiGroup.count({ where: { versionId: vid } })).toBe(1);
    expect(await db.endpointRevision.count({ where: { endpoint: { group: { versionId: vid } } } })).toBe(0);
  });

  it("versions: a changed endpoint gets a new version and keeps the old one; new, deprecated and removed are told apart", async () => {
    const vid = await load("m5");
    expect((await endpoints(vid)).every((e) => e.changeKind === "INITIAL" && e.versionLabel === "2.1.0")).toBe(true);

    const r = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: SPEC_MORE, mode: "merge_update" });
    expect(r).toMatchObject({ created: 2, updated: 1, unchanged: 0, breaking: 1 });
    expect(r.changes.map((c) => `${c.kind} ${c.method} ${c.path} ${c.version}`)).toEqual(["UPDATED GET /pets 2.2.0", "NEW GET /pets/{id} 2.2.0", "NEW GET /owners 2.2.0"]);

    const list = await db.endpoint.findFirstOrThrow({ where: { group: { versionId: vid }, operationId: "listPets" }, include: { revisions: true } });
    expect(list).toMatchObject({ versionLabel: "2.2.0", revision: 2, changeKind: "UPDATED", breaking: true });
    expect(list.revisions).toHaveLength(1);
    expect(list.revisions[0]).toMatchObject({ revision: 1, versionLabel: "2.1.0", changeKind: "INITIAL" });
    expect((list.revisions[0].snapshot as { summary: string }).summary).toBe("List pets");
    expect(JSON.stringify(list.changeNotes)).toContain("Bỏ tham số `limit`");
    expect(JSON.stringify(list.changeNotes)).toContain("Response 200: không còn trả về nội dung");

    // Same file again: nothing to do.
    const again = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: SPEC_MORE, mode: "merge_update" });
    expect(again).toMatchObject({ created: 0, updated: 0, unchanged: 3, changes: [] });

    // Content changed but the file kept 2.2.0: the next patch version is used.
    const edited = SPEC_MORE.replace("List pets (updated)", "List pets (v3)");
    const r3 = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: edited, mode: "merge_update" });
    expect(r3.changes).toMatchObject([{ kind: "UPDATED", version: "2.2.1", breaking: false }]);
    expect(await db.endpointRevision.count({ where: { endpointId: list.id } })).toBe(2);

    // x-removed and deprecated.
    const r4 = await importIntoVersion({
      spaceId, versionId: vid, userId, filename: "more.yaml", mode: "merge_update",
      text: edited
        .replace("      summary: Get one pet", "      summary: Get one pet\n      x-removed: true")
        .replace("      summary: List owners", "      summary: List owners\n      deprecated: true"),
    });
    expect(r4).toMatchObject({ updated: 2, unchanged: 1, removed: 1, deprecated: 1 });
    expect(r4.changes.map((c) => `${c.kind}${c.breaking ? "!" : ""} ${c.path}`)).toEqual(["REMOVED! /pets/{id}", "DEPRECATED /owners"]);
  });

  it("first load: an empty version, or the next files of a batch that started empty, mark nothing as new", async () => {
    const v = await db.apiVersion.create({ data: { spaceId, label: "m6" } });
    const first = await importIntoVersion({ spaceId, versionId: v.id, userId, filename: "pets.yaml", text: SPEC, mode: "merge_update" });
    expect(first).toMatchObject({ firstLoad: true, created: 3, changes: [] });
    const next = await importIntoVersion({ spaceId, versionId: v.id, userId, filename: "more.yaml", text: SPEC_MORE, mode: "merge_update", continueFirstLoad: true });
    expect(next.firstLoad).toBe(true);
    expect((await endpoints(v.id)).filter((e) => e.changeKind === "NEW")).toHaveLength(0);
  });

  it("replace still wipes the version first", async () => {
    const vid = await load("m4");
    await db.endpoint.create({ data: { groupId: (await db.apiGroup.findFirstOrThrow({ where: { versionId: vid } })).id, slug: "manual-x", method: "GET", path: "/x", summary: "x" } });
    const r = await importIntoVersion({ spaceId, versionId: vid, userId, filename: "more.yaml", text: SPEC_MORE });
    expect(r).toMatchObject({ mode: "replace", created: 3, updated: 0 });
    expect(await endpoints(vid)).toHaveLength(3);
  });
});

describe("Try-it proxy SSRF controls", () => {
  it("classifies private and public addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1"]) expect(isPrivateIp(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "93.184.216.34", "2606:4700::1111"]) expect(isPrivateIp(ip), ip).toBe(false);
  });

  it("rejects servers that are not explicitly trusted", async () => {
    await expect(runTryIt({ server: "https://evil.example", method: "GET", path: "/", query: {}, headers: {} })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await db.apiServer.create({ data: { spaceId, url: "https://not-enabled.example", tryItEnabled: false } });
    await expect(runTryIt({ server: "https://not-enabled.example", method: "GET", path: "/", query: {}, headers: {} })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks trusted-but-internal targets (loopback / metadata) and path tricks", async () => {
    for (const url of ["http://127.0.0.1:9", "http://169.254.169.254", "http://localhost:9"]) {
      await db.apiServer.create({ data: { spaceId, url, tryItEnabled: true } });
      await expect(runTryIt({ server: url, method: "GET", path: "/x", query: {}, headers: {} }), url).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(runTryIt({ server: "http://127.0.0.1:9", method: "GET", path: "//evil.com/x", query: {}, headers: {} })).rejects.toBeInstanceOf(AppError);
    await expect(runTryIt({ server: "http://127.0.0.1:9", method: "TRACE", path: "/x", query: {}, headers: {} })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
