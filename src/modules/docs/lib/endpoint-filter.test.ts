import { describe, expect, it } from "vitest";
import { buildEndpointWhere, isFiltering, parseEndpointFilter } from "@/modules/docs/lib/endpoint-filter";

describe("parseEndpointFilter", () => {
  it("is empty by default", () => {
    const f = parseEndpointFilter({});
    expect(isFiltering(f)).toBe(false);
    expect(buildEndpointWhere(f)).toEqual({});
  });

  it("drops malformed values", () => {
    const f = parseEndpointFilter({ method: "nope", status: "x", from: "28/10/2026", to: "2026-13", dateField: "id" });
    expect(f).toMatchObject({ method: "", status: "", from: "", to: "", dateField: "updatedAt" });
  });

  it("normalises method case and trims the search text", () => {
    const f = parseEndpointFilter({ method: "post", q: "  login " });
    expect(f.method).toBe("POST");
    expect(f.q).toBe("login");
  });
});

describe("buildEndpointWhere", () => {
  it("searches summary, path and operationId case-insensitively", () => {
    const w = buildEndpointWhere(parseEndpointFilter({ q: "Login" }));
    expect(w.OR).toHaveLength(3);
    expect(w.OR?.[0]).toEqual({ summary: { contains: "Login", mode: "insensitive" } });
  });

  it("maps status", () => {
    expect(buildEndpointWhere(parseEndpointFilter({ status: "hidden" }))).toEqual({ published: false });
    expect(buildEndpointWhere(parseEndpointFilter({ status: "deprecated" }))).toEqual({ deprecated: true });
  });

  it("treats the end date as inclusive (Vietnam time)", () => {
    const w = buildEndpointWhere(parseEndpointFilter({ from: "2026-10-01", to: "2026-10-28", dateField: "createdAt" }));
    const r = w.createdAt as { gte: Date; lt: Date };
    expect(r.gte.toISOString()).toBe("2026-09-30T17:00:00.000Z");
    expect(r.lt.toISOString()).toBe("2026-10-28T17:00:00.000Z");
  });
});
