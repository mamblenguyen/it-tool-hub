import { describe, expect, it } from "vitest";
import { bcryptCompare, bcryptHash, generateNanoid, generatePassword, generateUuid, md5, sha } from "./crypto";
import { base64Decode, base64Encode, htmlDecode, htmlEncode, parseQueryParams, toCamelCase, toConstantCase, toKebabCase, toPascalCase, toSnakeCase, urlDecode, urlEncode } from "./encoder";
import { formatJson, formatSql, formatXml, jsonToGo, jsonToTypescript, jsonToYaml, minifyJson, yamlToJson } from "./formatter";
import { decodeJwt } from "./jwt";
import { testRegex } from "./regex";

describe("crypto utilities", () => {
  it("computes accurate md5 hashes", () => {
    expect(md5("hello world")).toBe("5eb63bbbe01eeed093cb22bb8f5acdc3");
    expect(md5("Tiếng Việt có dấu")).toBe("2685816742a99c7d25709613e8318d83");
    expect(md5("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
  });

  it("computes sha digests via Web Crypto", async () => {
    const s256 = await sha("hello world", "SHA-256");
    expect(s256).toBe("b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9");
  });

  it("generates and verifies bcrypt hashes", async () => {
    const hash = await bcryptHash("password123", 8);
    expect(await bcryptCompare("password123", hash)).toBe(true);
    expect(await bcryptCompare("wrong", hash)).toBe(false);
  });

  it("generates valid uuid v4 and nanoid", () => {
    const uuid = generateUuid();
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    const nano = generateNanoid(16);
    expect(nano).toHaveLength(16);
  });

  it("generates custom passwords according to options", () => {
    const pwd = generatePassword({
      length: 16,
      lowercase: true,
      uppercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: false,
    });
    expect(pwd).toHaveLength(16);
  });
});

describe("encoder utilities", () => {
  it("encodes and decodes base64 with UTF-8 / Vietnamese characters", () => {
    const original = "Xin chào IT Tool Hub! Đặng Thái Sơn 🚀";
    const encoded = base64Encode(original);
    expect(base64Decode(encoded)).toBe(original);
  });

  it("handles URL encoding and query params parsing", () => {
    const text = "name=Nguyễn Văn A&role=admin&active=true";
    const parsed = parseQueryParams(`https://example.com/api?${text}`);
    expect(parsed).toEqual([
      { key: "name", value: "Nguyễn Văn A" },
      { key: "role", value: "admin" },
      { key: "active", value: "true" },
    ]);
  });

  it("encodes and decodes HTML entities", () => {
    const raw = '<div class="alert">10 > 5 & 2 < 4</div>';
    const enc = htmlEncode(raw);
    expect(enc).toContain("&lt;div");
    expect(enc).toContain("&amp;");
    expect(htmlDecode(enc)).toBe(raw);
  });

  it("transforms text cases accurately", () => {
    const text = "hello_world_variable";
    expect(toCamelCase(text)).toBe("helloWorldVariable");
    expect(toPascalCase(text)).toBe("HelloWorldVariable");
    expect(toKebabCase("HelloWorldVariable")).toBe("hello-world-variable");
    expect(toSnakeCase("helloWorldVariable")).toBe("hello_world_variable");
    expect(toConstantCase("hello world")).toBe("HELLO_WORLD");
  });
});

describe("jwt decoder", () => {
  it("decodes valid jwt and parses expiration", () => {
    // Standard mock token: alg HS256, payload { sub: "1234567890", name: "John Doe", iat: 1516239022, exp: 9999999999 }
    const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjk5OTk5OTk5OTl9.4flK_i17_QW21AuhQGf_Wn2B7b94pSg27nO2e7t6j5k";
    const decoded = decodeJwt(token);
    expect(decoded.header.alg).toBe("HS256");
    expect(decoded.payload.name).toBe("John Doe");
    expect(decoded.status).toBe("valid");
    expect(decoded.expiresAt).toBeDefined();
  });

  it("detects expired tokens", () => {
    // expired token exp = 1000000000 (year 2001)
    const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiZXhwIjoxMDAwMDAwMDAwfQ.signature";
    const decoded = decodeJwt(token);
    expect(decoded.status).toBe("expired");
    expect(decoded.statusText).toContain("Đã hết hạn");
  });
});

describe("regex tester", () => {
  it("matches occurrences and groups correctly", () => {
    const result = testRegex("(\\d{4})-(\\d{2})-(\\d{2})", "g", "Date: 2026-11-15 and 2025-01-01");
    expect(result.isValid).toBe(true);
    expect(result.matchCount).toBe(2);
    expect(result.matches[0].groups[0].value).toBe("2026");
    expect(result.matches[0].groups[1].value).toBe("11");
  });
});

describe("formatter utilities", () => {
  const jsonStr = '{"name":"IT Tool Hub","tags":["tool","dev"],"active":true,"id":1}';

  it("formats and minifies JSON with statistics", () => {
    const { output, stats, error } = formatJson(jsonStr, "2", true);
    expect(error).toBeUndefined();
    expect(output).toContain('  "active": true');
    expect(stats?.keyCount).toBe(4);
    expect(stats?.depth).toBe(3);

    const min = minifyJson(output);
    expect(JSON.parse(min.output)).toEqual(JSON.parse(jsonStr));
  });

  it("converts JSON <-> YAML accurately", () => {
    const yamlRes = jsonToYaml(jsonStr);
    expect(yamlRes.error).toBeUndefined();
    expect(yamlRes.output).toContain("name: IT Tool Hub");

    const backJson = yamlToJson(yamlRes.output);
    expect(JSON.parse(backJson.output)).toEqual(JSON.parse(jsonStr));
  });

  it("generates TypeScript interfaces and Go structs from JSON", () => {
    const ts = jsonToTypescript(jsonStr, "AppConfig");
    expect(ts.output).toContain("export interface AppConfig {");
    expect(ts.output).toContain("name: string;");
    expect(ts.output).toContain("tags: string[];");

    const go = jsonToGo(jsonStr, "AppConfig");
    expect(go.output).toContain("type AppConfig struct {");
    expect(go.output).toContain('Name\tstring\t`json:"name"`');
  });

  it("formats SQL and XML", () => {
    const sql = "select u.id, u.name from users u where u.status = 'active' order by u.id desc";
    const formattedSql = formatSql(sql);
    expect(formattedSql).toContain("SELECT");
    expect(formattedSql).toContain("\nFROM");
    expect(formattedSql).toContain("\nWHERE");

    const xml = "<root><item id='1'><name>Test</name></item></root>";
    const formattedXml = formatXml(xml);
    expect(formattedXml.output).toContain("<root>\n  <item");
  });
});
