import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { importIntoVersion, parseOpenApi, parseSpecText, type ParsedOperation } from "@/modules/docs/services/openapi";

// Every sample under /samples must stay importable through the real importer.
const dir = path.resolve(__dirname, "../../../../samples");
const files = readdirSync(dir).filter((f) => /\.(ya?ml|json)$/i.test(f));

describe("sample OpenAPI files", () => {
  it.each(files)("%s validates and parses", async (file) => {
    const { doc } = parseSpecText(readFileSync(path.join(dir, file), "utf8"), file);
    const spec = await parseOpenApi(doc);
    expect(spec.operations.length).toBeGreaterThan(0);
    // every operation has a unique id and at least one response
    const ids = spec.operations.map((o) => o.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const op of spec.operations) expect(op.responses.length).toBeGreaterThan(0);
  });

  it("365home-user: 13 operations in 3 groups, authenticated ones flagged", async () => {
    const { doc } = parseSpecText(readFileSync(path.join(dir, "365home-user.openapi.yaml"), "utf8"), "x.yaml");
    const spec = await parseOpenApi(doc);
    expect(spec.operations).toHaveLength(13);
    expect(new Set(spec.operations.map((o) => o.tags[0])).size).toBe(3);
    const open = spec.operations.filter((o) => !o.authRequired).map((o) => o.operationId).sort();
    expect(open).toEqual(["login", "register", "sendOtp", "verifyOtp"]);
    expect(spec.operations.find((o) => o.operationId === "updateMe")?.requestContentType).toBe("multipart/form-data");
  });

  it("365home-admin-phong-banggia: 8 operations in 2 groups", async () => {
    const { doc } = parseSpecText(readFileSync(path.join(dir, "365home-admin-phong-banggia.openapi.yaml"), "utf8"), "x.yaml");
    const spec = await parseOpenApi(doc);
    expect(spec.operations).toHaveLength(8);
    const groups = new Map<string, number>();
    for (const o of spec.operations) groups.set(o.tags[0], (groups.get(o.tags[0]) ?? 0) + 1);
    expect(Object.fromEntries(groups)).toEqual({ "Sao chép phòng": 2, "Bảng giá - Giá theo thứ": 6 });
    expect(spec.servers[0].url).toBe("https://365home.vn/api");
  });

  it("365home-full: every operation has exactly one module group, and the whole file imports into the database", async () => {
    const text = readFileSync(path.join(dir, "365home-full.openapi.yaml"), "utf8");
    const spec = await parseOpenApi(parseSpecText(text, "365home-full.openapi.yaml").doc);
    expect(spec.operations.length).toBeGreaterThan(800);
    expect(spec.operations.every((o) => o.tags.length === 1)).toBe(true);
    const tags = [...new Set(spec.operations.map((o) => o.tags[0]))];
    expect(tags.every((t) => t.includes(" · "))).toBe(true);
    // same method+path never appears twice
    const keys = spec.operations.map((o) => `${o.method} ${o.path}`);
    expect(new Set(keys).size).toBe(keys.length);

    const tag = `full${Date.now().toString(36)}`;
    const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "F", passwordHash: "x" } });
    const space = await db.space.create({ data: { slug: tag, title: "Full" } });
    const version = await db.apiVersion.create({ data: { spaceId: space.id, label: "v1" } });
    try {
      const started = Date.now();
      const result = await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "365home-full.openapi.yaml", text });
      console.log(`365home-full import: ${result.endpoints} endpoints / ${result.groups} groups in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      expect(result).toMatchObject({ groups: tags.length, endpoints: spec.operations.length, created: spec.operations.length });
      const groups = await db.apiGroup.findMany({ where: { versionId: version.id }, orderBy: { position: "asc" } });
      expect(groups.map((g) => g.title)).toEqual(tags);
    } finally {
      await db.space.delete({ where: { id: space.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  }, 180_000);

  it("365home-theo-doi-tuong and 365home-theo-module: the split files are valid and each add up to the full file", async () => {
    const full = await parseOpenApi(parseSpecText(readFileSync(path.join(dir, "365home-full.openapi.yaml"), "utf8"), "full.yaml").doc);
    const fullKeys = full.operations.map((o) => `${o.method} ${o.path}`).sort();
    const collect = (root: string) => {
      const out: string[] = [];
      const walk = (d: string) => {
        for (const e of readdirSync(d, { withFileTypes: true })) {
          if (e.isDirectory()) walk(path.join(d, e.name));
          else if (e.name.endsWith(".openapi.yaml")) out.push(path.join(d, e.name));
        }
      };
      walk(root);
      return out;
    };

    const audienceFiles = collect(path.join(dir, "365home-theo-doi-tuong"));
    expect(audienceFiles.length).toBeGreaterThanOrEqual(5);
    const moduleFiles = collect(path.join(dir, "365home-theo-module"));
    expect(moduleFiles.length).toBeGreaterThan(100);

    for (const [files, maxOps, expectOneGroup] of [[audienceFiles, 400, false], [moduleFiles, 40, true]] as const) {
      const keys: string[] = [];
      for (const f of files) {
        const spec = await parseOpenApi(parseSpecText(readFileSync(f, "utf8"), f).doc);
        expect(spec.operations.length).toBeLessThan(maxOps); // small enough to import in one request
        if (expectOneGroup) expect(new Set(spec.operations.map((o) => o.tags[0])).size).toBe(1);
        keys.push(...spec.operations.map((o) => `${o.method} ${o.path}`));
      }
      expect(keys.sort()).toEqual(fullKeys);
    }
  }, 120_000);

  it("importing every module file one after another (merge) gives the same groups and endpoints as the full file", async () => {
    const root = path.join(dir, "365home-theo-module");
    const files: string[] = [];
    for (const d of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
      for (const f of readdirSync(path.join(root, d.name)).filter((n) => n.endsWith(".openapi.yaml"))) files.push(path.join(root, d.name, f));
    }
    const full = await parseOpenApi(parseSpecText(readFileSync(path.join(dir, "365home-full.openapi.yaml"), "utf8"), "full.yaml").doc);

    const tag = `mod${Date.now().toString(36)}`;
    const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "M", passwordHash: "x" } });
    const space = await db.space.create({ data: { slug: tag, title: "Modules" } });
    const version = await db.apiVersion.create({ data: { spaceId: space.id, label: "v1" } });
    try {
      for (const f of files) await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: path.basename(f), text: readFileSync(f, "utf8"), mode: "merge_update" });
      const endpoints = await db.endpoint.count({ where: { group: { versionId: version.id } } });
      const groups = await db.apiGroup.count({ where: { versionId: version.id } });
      expect(endpoints).toBe(full.operations.length);
      expect(groups).toBe(new Set(full.operations.map((o) => o.tags[0])).size);
    } finally {
      await db.space.delete({ where: { id: space.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  }, 180_000);

  it("importing into one group puts every endpoint there, whatever the file's tags say", async () => {
    const tag = `grp${Date.now().toString(36)}`;
    const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "G", passwordHash: "x" } });
    const space = await db.space.create({ data: { slug: tag, title: "Group import" } });
    const version = await db.apiVersion.create({ data: { spaceId: space.id, label: "v1" } });
    const group = await db.apiGroup.create({ data: { versionId: version.id, slug: "cu-dan-tong-quan", title: "Minihouse Client · Tổng quan" } });
    const other = await db.apiGroup.create({ data: { versionId: version.id, slug: "khac", title: "Khác" } });
    try {
      const text = readFileSync(path.join(dir, "MAU-THEM-1-ENDPOINT.openapi.yaml"), "utf8").replace("Minihouse Client · Tổng quan", "Một tag hoàn toàn khác");
      const result = await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "one.yaml", text, groupId: other.id });
      expect(result).toMatchObject({ created: 1 });
      const eps = await db.endpoint.findMany({ where: { group: { versionId: version.id } } });
      expect(eps).toHaveLength(1);
      expect(eps[0].groupId).toBe(other.id); // the file's tag is ignored
      expect(await db.apiGroup.count({ where: { versionId: version.id } })).toBe(2); // no new group created
      // Same file into another group: added there, the copy in the other group is untouched.
      const before = await db.endpoint.findFirstOrThrow({ where: { groupId: other.id }, include: { parameters: true, responses: true } });
      const again = await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "one.yaml", text: text.replace(/summary: .*/, "summary: Sửa ở file mới"), groupId: group.id });
      expect(again).toMatchObject({ created: 1, updated: 0 });
      expect(await db.endpoint.count({ where: { groupId: group.id } })).toBe(1);
      const after = await db.endpoint.findUniqueOrThrow({ where: { id: before.id }, include: { parameters: true, responses: true } });
      expect(after.groupId).toBe(other.id);
      expect(after.summary).toBe(before.summary);
      expect(after.updatedAt).toEqual(before.updatedAt);
      // Re-importing into the same group refreshes only that group's copy.
      expect(await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "one.yaml", text, groupId: group.id })).toMatchObject({ created: 0, updated: 1 });
      expect((await db.endpoint.findUniqueOrThrow({ where: { id: before.id } })).updatedAt).toEqual(before.updatedAt);
      // replace is refused for a single group (it would wipe the whole version)
      await expect(importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "one.yaml", text, groupId: group.id, mode: "replace" })).rejects.toThrow();
      // a group of another version is refused
      await expect(importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "one.yaml", text, groupId: "does-not-exist" })).rejects.toThrow();
    } finally {
      await db.space.delete({ where: { id: space.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  });

  it("the three templates (OpenAPI YAML, OpenAPI JSON, Swagger 2.0) describe the same API", async () => {
    const load = async (file: string) => parseOpenApi(parseSpecText(readFileSync(path.join(dir, file), "utf8"), file).doc);
    const specs = await Promise.all(["MAU-FILE-API.openapi.yaml", "MAU-FILE-API.openapi.json", "MAU-FILE-API.swagger2.yaml"].map(load));
    const sig = (o: { method: string; path: string; operationId?: string }) => `${o.method} ${o.path} ${o.operationId}`;
    const base = specs[0].operations.map(sig).sort();
    expect(base).toHaveLength(7);
    for (const spec of specs) {
      expect(spec.operations.map(sig).sort()).toEqual(base);
      const byId = Object.fromEntries(spec.operations.map((o) => [o.operationId, o])) as Record<string, ParsedOperation>;
      // JSON body, multipart upload, path/query parameters, public + deprecated flags, default auth
      expect(byId.createItem.requestContentType).toBe("application/json");
      expect(JSON.stringify(byId.createItem.requestBodySchema)).toContain("name");
      expect(byId.createItem.requestBodyExample).toMatchObject({ name: "Phòng Deluxe" });
      expect(byId.uploadItemAttachment.requestContentType).toBe("multipart/form-data");
      expect(JSON.stringify(byId.uploadItemAttachment.requestBodySchema)).toContain("binary");
      expect(byId.getItem.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ location: "PATH", name: "id", required: true })]));
      expect(byId.listItems.parameters.map((p) => p.name).sort()).toEqual(["page", "status"]);
      expect(byId.listPublicItems.authRequired).toBe(false);
      expect(byId.getItem.authRequired).toBe(true);
      expect(byId.searchItemsLegacy.deprecated).toBe(true);
      expect(byId.listItems.responses.find((r) => r.statusCode === 200)?.example).toBeTruthy();
      expect(spec.servers[0]?.url).toContain("ten-mien-cua-ban.com");
      expect(spec.schemas.map((x) => x.name)).toEqual(expect.arrayContaining(["Item", "Error"]));
    }
  });

  it.each(["MAU-FILE-API.openapi.yaml", "MAU-FILE-API.openapi.json", "MAU-FILE-API.swagger2.yaml"])("%s imports into the database with body, upload and parameters intact", async (file) => {
    const tag = `tpl${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "T", passwordHash: "x" } });
    const space = await db.space.create({ data: { slug: tag, title: "Tpl" } });
    const version = await db.apiVersion.create({ data: { spaceId: space.id, label: "v1" } });
    try {
      const result = await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: file, text: readFileSync(path.join(dir, file), "utf8") });
      expect(result).toMatchObject({ groups: 1, created: 7, endpoints: 7 });
      const eps = await db.endpoint.findMany({ where: { group: { versionId: version.id } }, include: { parameters: true, responses: true } });
      const create = eps.find((e) => e.operationId === "createItem")!;
      expect(create.requestContentType).toBe("application/json");
      expect(create.requestBodyExample).toMatchObject({ name: "Phòng Deluxe" });
      expect(eps.find((e) => e.operationId === "uploadItemAttachment")!.requestContentType).toBe("multipart/form-data");
      expect(eps.find((e) => e.operationId === "getItem")!.parameters[0]).toMatchObject({ location: "PATH", name: "id", required: true });
      expect(eps.find((e) => e.operationId === "listItems")!.responses.find((r) => r.statusCode === 200)?.example).toBeTruthy();
      expect(eps.find((e) => e.operationId === "searchItemsLegacy")!.deprecated).toBe(true);
      expect(eps.find((e) => e.operationId === "listPublicItems")!.authRequired).toBe(false);
    } finally {
      await db.space.delete({ where: { id: space.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  });

  it("365home-user imports into the database as 3 groups / 13 endpoints", async () => {
    const tag = `smp${Date.now().toString(36)}`;
    const user = await db.user.create({ data: { email: `${tag}@test.local`, name: "S", passwordHash: "x" } });
    const space = await db.space.create({ data: { slug: tag, title: "Sample" } });
    const version = await db.apiVersion.create({ data: { spaceId: space.id, label: "v1" } });
    try {
      const text = readFileSync(path.join(dir, "365home-user.openapi.yaml"), "utf8");
      const result = await importIntoVersion({ spaceId: space.id, versionId: version.id, userId: user.id, filename: "365home-user.openapi.yaml", text });
      expect(result).toMatchObject({ groups: 3, endpoints: 13 });
      const groups = await db.apiGroup.findMany({ where: { versionId: version.id }, orderBy: { position: "asc" }, include: { _count: { select: { endpoints: true } } } });
      expect(groups.map((g) => [g.slug, g._count.endpoints])).toEqual([["dang-nhap-dang-ky", 5], ["tai-khoan", 6], ["thiet-bi-fcm", 2]]);
    } finally {
      await db.space.delete({ where: { id: space.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  });
});

afterAll(async () => {
  await db.$disconnect();
});
