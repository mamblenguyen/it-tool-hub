import { describe, expect, it } from "vitest";
import { buildUrl, exampleFromSchema, generateSample, type SampleInput } from "@/modules/docs/lib/code-samples";

const input: SampleInput = {
  method: "POST",
  path: "/users/{id}/notes",
  baseUrl: "https://api.example.com/v1/",
  authRequired: true,
  params: [
    { location: "PATH", name: "id", required: true, example: "42" },
    { location: "QUERY", name: "dry_run", required: true, type: "boolean" },
    { location: "QUERY", name: "optional", required: false },
  ],
  body: { text: "it's fine", n: 1 },
};

describe("code samples", () => {
  it("builds the URL with path and required query params only", () => {
    expect(buildUrl(input)).toBe("https://api.example.com/v1/users/42/notes?dry_run=true");
  });
  it("generates all four languages with auth and body", () => {
    const curl = generateSample("curl", input);
    expect(curl).toContain("curl -X POST");
    expect(curl).toContain("Authorization: Bearer $API_KEY");
    expect(curl).toContain(String.raw`'{"text":"it'\''s fine","n":1}'`);
    expect(generateSample("javascript", input)).toContain("await fetch(");
    expect(generateSample("php", input)).toContain("curl_init(");
    expect(generateSample("python", input)).toContain("requests.request(");
  });
  it("derives examples from schemas", () => {
    expect(exampleFromSchema({ type: "object", properties: { a: { type: "integer" }, b: { type: "string", enum: ["x"] } } })).toEqual({ a: 0, b: "x" });
  });
});
