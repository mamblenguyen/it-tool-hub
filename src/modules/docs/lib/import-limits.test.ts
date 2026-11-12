import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { formatMb, maxImportBytes, maxImportEndpoints } from "@/modules/docs/lib/import-limits";
import { decodeUpload, parseSpecText } from "@/modules/docs/services/openapi";

const MB = 1024 * 1024;
const saved = { mb: process.env.OPENAPI_MAX_MB, ops: process.env.OPENAPI_MAX_ENDPOINTS };
afterEach(() => {
  process.env.OPENAPI_MAX_MB = saved.mb;
  process.env.OPENAPI_MAX_ENDPOINTS = saved.ops;
  if (saved.mb === undefined) delete process.env.OPENAPI_MAX_MB;
  if (saved.ops === undefined) delete process.env.OPENAPI_MAX_ENDPOINTS;
});

describe("import limits", () => {
  it("defaults to 20MB / 5000 endpoints and reads OPENAPI_MAX_MB / OPENAPI_MAX_ENDPOINTS within bounds", () => {
    delete process.env.OPENAPI_MAX_MB;
    delete process.env.OPENAPI_MAX_ENDPOINTS;
    expect(maxImportBytes()).toBe(20 * MB);
    expect(maxImportEndpoints()).toBe(5000);
    process.env.OPENAPI_MAX_MB = "50";
    expect(maxImportBytes()).toBe(50 * MB);
    process.env.OPENAPI_MAX_MB = "500"; // capped
    expect(maxImportBytes()).toBe(100 * MB);
    process.env.OPENAPI_MAX_MB = "abc"; // invalid → default
    expect(maxImportBytes()).toBe(20 * MB);
    process.env.OPENAPI_MAX_ENDPOINTS = "8000";
    expect(maxImportEndpoints()).toBe(8000);
    expect(formatMb(4.4 * MB)).toBe("4.4MB");
    expect(formatMb(20 * MB)).toBe("20MB");
  });

  it("decodes gzipped uploads (what the browser sends) and plain ones", () => {
    const yaml = "openapi: 3.0.3\ninfo: { title: Tiến lên, version: 2.1.0 }\n";
    expect(decodeUpload(gzipSync(Buffer.from(yaml)))).toBe(yaml);
    expect(decodeUpload(Buffer.from(yaml))).toBe(yaml);
    expect(() => decodeUpload(Buffer.from([0x1f, 0x8b, 1, 2, 3]))).toThrow(/gzip/);
  });

  it("a 4.4MB file gzips far below the upload cap, and the decompressed size is still enforced", () => {
    // realistic, repetitive OpenAPI-like text
    const block = "  /games/tien-len/rooms/{id}:\n    get:\n      summary: '[CLIENT] Tiến lên — Trạng thái phòng'\n      responses: { '200': { description: ok } }\n";
    const big = block.repeat(Math.ceil((4.4 * MB) / block.length));
    expect(gzipSync(Buffer.from(big)).length).toBeLessThan(0.5 * MB);
    process.env.OPENAPI_MAX_MB = "2";
    expect(() => decodeUpload(gzipSync(Buffer.from(big)))).toThrow(/2MB/); // stops decompressing, no memory blow-up
    expect(() => parseSpecText(big, "big.yaml")).toThrow(/2MB/);
  });
});
