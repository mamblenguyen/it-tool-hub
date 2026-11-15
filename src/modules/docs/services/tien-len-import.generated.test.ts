import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";
import { contentFromOp, parseOpenApi, parseSpecText, planChange } from "@/modules/docs/services/openapi";

describe("Tiến Lên permission OpenAPI import", () => {
  it("is importable and every endpoint has a supported access marker", async () => {
    const filename = path.join(process.cwd(), "samples", "API_TienLen.permissions.openapi.yaml");
    const spec = await parseOpenApi(parseSpecText(readFileSync(filename, "utf8"), filename).doc);
    const operations = spec.operations;
    expect(operations.length).toBeGreaterThan(0);
    expect(operations.every((operation) => parseEndpointAccess(operation.summary).roles.length > 0)).toBe(true);
    expect(operations.some((operation) => parseEndpointAccess(operation.summary).roles.includes("client"))).toBe(true);
    expect(operations.some((operation) => parseEndpointAccess(operation.summary).roles.includes("super_admin"))).toBe(true);
  });

  it("provides two complete chronological versions with accurate non-breaking changes", async () => {
    const load = async (name: string) => {
      const filename = path.join(process.cwd(), "samples", name);
      return parseOpenApi(parseSpecText(readFileSync(filename, "utf8"), filename).doc);
    };
    const points = await load("API_TienLen.2026-11-14.points.openapi.yaml");
    const permissions = await load("API_TienLen.2026-11-15.permissions.openapi.yaml");
    expect(points.version).toBe("1.1.0");
    expect(permissions.version).toBe("1.2.0");
    expect(points.operations).toHaveLength(permissions.operations.length);
    expect(points.operations.every((op) => parseEndpointAccess(op.summary).roles.length === 0)).toBe(true);
    expect(permissions.operations.every((op) => parseEndpointAccess(op.summary).roles.length > 0)).toBe(true);

    const before = new Map(points.operations.map((op) => [`${op.method} ${op.path}`, op]));
    const plans = permissions.operations.map((op) => planChange({ content: contentFromOp(before.get(`${op.method} ${op.path}`)!), versionLabel: points.version, pastLabels: [], changeKind: "INITIAL" }, op, permissions.version, false));
    expect(plans.every((plan) => plan.action === "update")).toBe(true);
    expect(plans.filter((plan) => plan.action === "update" && plan.breaking)).toHaveLength(0);

    const pointChanges = points.operations.filter((op) => op.changes.length > 0);
    expect(pointChanges.map((op) => `${op.method} ${op.path}`).sort()).toEqual([
      "GET /admin/games/points/customers/{id}",
      "GET /admin/games/points/transactions",
      "GET /games/points",
      "POST /admin/games/points/adjust",
    ]);
  });
});
