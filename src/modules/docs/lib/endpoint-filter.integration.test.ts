import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { buildEndpointWhere, parseEndpointFilter } from "@/modules/docs/lib/endpoint-filter";

describe("endpoint filter against the database", () => {
  afterAll(() => db.$disconnect());

  it("runs every filter combination without a query error", async () => {
    const cases = [{ q: "login" }, { method: "post" }, { status: "hidden" }, { status: "deprecated" }, { from: "2020-01-01", to: "2099-12-31", dateField: "createdAt" }, { q: "a", method: "GET", status: "published", from: "2020-01-01" }];
    for (const c of cases) {
      const rows = await db.endpoint.findMany({ where: buildEndpointWhere(parseEndpointFilter(c)), take: 1 });
      expect(Array.isArray(rows)).toBe(true);
    }
  });
});
