import { describe, expect, it } from "vitest";
import { bumpVersion, compareVersions, diffEndpoint, pickVersion, sameContent, stableStringify, type EndpointContent } from "@/modules/docs/lib/endpoint-diff";
import { isRecent, readNotes, visibleChange } from "@/modules/docs/lib/endpoint-change";

const base = (): EndpointContent => ({
  summary: "Chi tiết đối tác",
  description: "Lấy thông tin đối tác",
  authRequired: true,
  authScheme: "bearerAuth",
  requiredScopes: [],
  deprecated: false,
  requestContentType: "application/json",
  requestBodySchema: { type: "object", required: ["name"], properties: { name: { type: "string" }, note: { type: "string" } } },
  requestBodyExample: { name: "A" },
  parameters: [
    { location: "PATH", name: "partner", required: true, type: "integer", description: null, example: "1", schema: { type: "integer" } },
    { location: "QUERY", name: "status", required: false, type: "string", description: null, example: null, schema: { type: "string", enum: ["active", "paused"] } },
  ],
  responses: [
    { statusCode: 200, description: "OK", contentType: "application/json", schema: { type: "object", properties: { data: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" } } } } }, example: null },
  ],
});
const texts = (c: EndpointContent) => diffEndpoint(base(), c).notes.map((n) => `${n.breaking ? "!" : ""}${n.text}`);

describe("sameContent", () => {
  it("ignores key order, undefined vs null and parameter order (jsonb round trip)", () => {
    const a = base();
    const b = base();
    b.parameters.reverse();
    b.requestBodySchema = { properties: { note: { type: "string" }, name: { type: "string" } }, required: ["name"], type: "object" };
    (b as { description: string | null | undefined }).description = "Lấy thông tin đối tác";
    expect(sameContent(a, b)).toBe(true);
    expect(stableStringify({ b: 1, a: undefined, c: [{ y: 1, x: 2 }] })).toBe('{"b":1,"c":[{"x":2,"y":1}]}');
  });

  it("sees a change in an example", () => {
    const b = base();
    b.requestBodyExample = { name: "B" };
    expect(sameContent(base(), b)).toBe(false);
    expect(texts(b)).toEqual(["Cập nhật ví dụ / chi tiết nhỏ trong tài liệu"]);
  });
});

describe("diffEndpoint", () => {
  it("a new response field is not breaking, a removed one is", () => {
    const b = base();
    const data = ((b.responses[0].schema as never as { properties: { data: { properties: Record<string, unknown> } } }).properties.data.properties);
    data.review_exempt = { type: "boolean" };
    delete data.name;
    expect(texts(b)).toEqual(["Response 200: thêm field `data.review_exempt`", "!Response 200: bỏ field `data.name`"]);
    expect(diffEndpoint(base(), b).breaking).toBe(true);
  });

  it("request: new required field breaks, new optional field does not, removed field does not", () => {
    const b = base();
    b.requestBodySchema = { type: "object", required: ["name", "email"], properties: { name: { type: "string" }, email: { type: "string" }, tags: { type: "array" } } };
    expect(texts(b)).toEqual(["!Request body: thêm field bắt buộc `email`", "Request body: thêm field `tags` (không bắt buộc)", "Request body: bỏ field `note`"]);
  });

  it("parameters: added required, made required, type change, enum values", () => {
    const b = base();
    b.parameters = [
      { location: "PATH", name: "partner", required: true, type: "string", description: null, example: "1", schema: { type: "string" } },
      { location: "QUERY", name: "status", required: true, type: "string", description: null, example: null, schema: { type: "string", enum: ["active", "archived"] } },
      { location: "HEADER", name: "X-Partner-Id", required: true, type: "string", description: null, example: null, schema: { type: "string" } },
    ];
    expect(texts(b)).toEqual([
      "!Thêm tham số bắt buộc `X-Partner-Id` (header)",
      "!Tham số `partner` (path): đổi kiểu integer → string",
      "!Tham số `status` (query) chuyển thành bắt buộc",
      "Tham số `status` (query): thêm giá trị \"archived\"",
      "!Tham số `status` (query): bỏ giá trị \"paused\"",
    ]);
  });

  it("auth, deprecated, responses added / removed", () => {
    const b = base();
    b.authRequired = false;
    b.deprecated = true;
    b.responses = [...b.responses, { statusCode: 422, description: "Hồ sơ review_exempt", contentType: null, schema: null, example: null }];
    expect(texts(b)).toEqual(["Không còn yêu cầu đăng nhập", "Đánh dấu deprecated: nên chuyển sang API thay thế", "Thêm response 422 (Hồ sơ review_exempt)"]);
    const c = base();
    c.authRequired = false;
    expect(diffEndpoint(c, base()).notes[0]).toEqual({ text: "Bắt buộc đăng nhập (trước đây công khai)", breaking: true });
  });

  it("array items and type changes inside a response", () => {
    const a = base();
    a.responses[0].schema = { type: "object", properties: { items: { type: "array", items: { type: "object", properties: { price: { type: "integer" } } } } } };
    const b = base();
    b.responses[0].schema = { type: "object", properties: { items: { type: "array", items: { type: "object", properties: { price: { type: "string" } } } } } };
    expect(diffEndpoint(a, b).notes).toEqual([{ text: "Response 200: `items[].price`: đổi kiểu integer → string", breaking: true }]);
  });
});

describe("versions", () => {
  it("compares naturally and bumps the patch number", () => {
    expect(["1.10.0", "1.9.0", "v1.2.0"].sort(compareVersions)).toEqual(["v1.2.0", "1.9.0", "1.10.0"]);
    expect(bumpVersion("1.0.0", [])).toBe("1.0.1");
    expect(bumpVersion("1.0.0", ["1.0.1"])).toBe("1.0.2");
    expect(bumpVersion("v2.1", [])).toBe("v2.1.1");
    expect(bumpVersion("2026.11.05", [])).toBe("2026.11.6");
    expect(bumpVersion("beta", [])).toBe("beta.1");
  });

  it("uses the file's version when it is new and newest, otherwise the next free one", () => {
    expect(pickVersion("1.1.0", ["1.0.0"])).toBe("1.1.0");
    expect(pickVersion("1.0.0", ["1.0.0"])).toBe("1.0.1"); // content changed but the file kept its version
    expect(pickVersion("1.0.0", ["1.0.0", "1.0.1"])).toBe("1.0.2");
    expect(pickVersion("1.0.0", ["1.2.0", null])).toBe("1.2.1"); // file is older than what we have
    expect(pickVersion("1.0.0", [null])).toBe("1.0.0"); // loaded before versions were tracked
  });
});

describe("endpoint-change", () => {
  it("reads stored notes in both shapes and shows recent marks only", () => {
    expect(readNotes(["a", { text: "b", breaking: true }, 3])).toEqual([{ text: "a" }, { text: "b", breaking: true }]);
    const old = new Date(Date.now() - 60 * 24 * 3600 * 1000);
    expect(isRecent(new Date())).toBe(true);
    expect(isRecent(old)).toBe(false);
    expect(visibleChange("NEW", old, true)).toBeNull();
    expect(visibleChange("NEW", old, false)).toBe("NEW");
    expect(visibleChange("REMOVED", old, true)).toBe("REMOVED");
    expect(visibleChange("INITIAL", new Date(), false)).toBeNull();
  });
});
