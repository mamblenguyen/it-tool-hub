import { readFileSync } from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { describe, expect, it, vi } from "vitest";

// Only the pure parse / plan functions are used: keep the database client out so this runs anywhere.
vi.mock("@/core/db", () => ({ db: {} }));
vi.mock("@/core/audit", () => ({ audit: async () => {} }));
vi.mock("@/generated/prisma/client", () => ({ Prisma: {} }));

import { contentFromOp, parseOpenApi, parseSpecText, planChange, type ExistingState } from "@/modules/docs/services/openapi";

/**
 * MAU-MODULE-CHUAN.openapi.yaml is the one living file per module: it is edited and re-imported on every release.
 * This replays the life of that file (base → new API → 1st edit → 2nd edit → forgot to bump → deprecated → removed)
 * through planChange, so the rules written in its header can not drift from what the import really does.
 */
const FILE = "MAU-MODULE-CHUAN.openapi.yaml";
const text = readFileSync(path.resolve(__dirname, "../../../../samples", FILE), "utf8");

type Doc = { info: { version: string }; paths: Record<string, Record<string, Record<string, unknown>>> };
const base = () => parseSpecText(text, FILE).doc as unknown as Doc;

/** The commented "KHUNG MẪU (1) API MỚI" block, uncommented exactly as the file tells people to do. */
function newApiSnippet(): Doc["paths"] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.includes("(1) API MỚI"));
  const end = lines.findIndex((l, i) => i > start && l.includes("(2) API SỬA"));
  return YAML.parse(lines.slice(start + 1, end).map((l) => l.slice(1)).join("\n"));
}

async function release(store: Map<string, ExistingState>, doc: Doc, firstLoad = false) {
  const spec = await parseOpenApi(structuredClone(doc) as never);
  const lines: string[] = [];
  const notes: Record<string, string[]> = {};
  for (const op of spec.operations) {
    const key = `${op.method} ${op.path}`;
    const existing = store.get(key);
    const plan = planChange(existing, op, op.version ?? spec.version, firstLoad);
    if (plan.action === "unchanged") continue;
    store.set(key, {
      content: contentFromOp(op),
      versionLabel: plan.version,
      pastLabels: existing ? [...existing.pastLabels, existing.versionLabel] : [],
      changeKind: plan.kind,
    });
    lines.push(`${plan.kind}${plan.action === "update" && plan.breaking ? "!" : ""} ${key} ${plan.version}`);
    notes[key] = plan.notes.map((n) => n.text);
  }
  return { lines, notes };
}

describe("MAU-MODULE-CHUAN — one living file per module", () => {
  it("is a valid OpenAPI file: 8 basic endpoints, one module tag, every endpoint at 1.0.0", async () => {
    const spec = await parseOpenApi(base() as never);
    expect(spec.version).toBe("1.0.0");
    expect(spec.operations.map((o) => `${o.method} ${o.path}`)).toEqual([
      "GET /products",
      "POST /products",
      "GET /products/{product}",
      "PUT /products/{product}",
      "DELETE /products/{product}",
      "PATCH /products/{product}/status",
      "POST /products/{product}/image",
      "GET /public/products",
    ]);
    expect(new Set(spec.operations.flatMap((o) => o.tags))).toEqual(new Set(["Sản phẩm"]));
    expect(spec.operations.every((o) => o.version === "1.0.0" && o.responses.length > 0)).toBe(true);
    const pub = spec.operations.find((o) => o.path === "/public/products")!;
    expect(pub.authRequired).toBe(false);
    expect(spec.operations.filter((o) => o.authRequired)).toHaveLength(7);
    // $ref'd shared path parameter is resolved on every method of the path
    expect(spec.operations.find((o) => o.method === "DELETE")!.parameters.map((p) => p.name)).toEqual(["product"]);
  });

  it("follows the release rules written in the file header", async () => {
    const store = new Map<string, ExistingState>();

    // Bản đầu: không gắn nhãn "Mới".
    const v100 = await release(store, base(), true);
    expect(v100.lines).toHaveLength(8);
    expect(v100.lines.every((l) => l.startsWith("INITIAL ") && l.endsWith(" 1.0.0"))).toBe(true);

    // Import lại y nguyên → không đổi gì.
    expect((await release(store, base())).lines).toEqual([]);

    // 1.1.0: API MỚI (khung mẫu 1) + API SỬA LẦN 1 (thêm tham số không bắt buộc).
    const d110 = base();
    d110.info.version = "1.1.0";
    Object.assign(d110.paths, newApiSnippet());
    const list = d110.paths["/products"].get;
    list["x-version"] = "1.1.0";
    list["x-changes"] = ["Thêm bộ lọc theo khoảng giá."];
    (list.parameters as unknown[]).push({ name: "price_min", in: "query", required: false, schema: { type: "number" } });
    const r110 = await release(store, d110);
    expect(r110.lines).toEqual(["UPDATED GET /products 1.1.0", "NEW POST /products/{product}/duplicate 1.1.0"]);
    expect(r110.notes["GET /products"][0]).toBe("Thêm bộ lọc theo khoảng giá.");
    expect(r110.notes["GET /products"].length).toBeGreaterThan(1); // + thay đổi tự phát hiện

    // Chỉ sửa x-changes, nội dung không đổi → không tạo phiên bản.
    const same = structuredClone(d110);
    same.paths["/products"].get["x-changes"] = ["Ghi chú khác"];
    expect((await release(store, same)).lines).toEqual([]);

    // 1.2.0: API SỬA LẦN 2 — tăng x-version, thay x-changes.
    const d120 = structuredClone(d110);
    d120.info.version = "1.2.0";
    const list2 = d120.paths["/products"].get;
    list2["x-version"] = "1.2.0";
    list2["x-changes"] = ["Thêm sắp xếp theo giá."];
    (list2.parameters as unknown[]).push({ name: "sort", in: "query", required: false, schema: { type: "string", enum: ["price", "-price"] } });
    expect((await release(store, d120)).lines).toEqual(["UPDATED GET /products 1.2.0"]);

    // Quên tăng version: hệ thống tự đặt bản vá kế tiếp.
    const forgot = structuredClone(d120);
    forgot.paths["/products"].get.summary = "Danh sách sản phẩm (có lọc)";
    expect((await release(store, forgot)).lines).toEqual(["UPDATED GET /products 1.2.1"]);
    expect(store.get("GET /products")!.pastLabels).toEqual(["1.0.0", "1.1.0", "1.2.0"]);

    // 1.3.0: sắp ngừng dùng.
    const d130 = structuredClone(forgot);
    d130.info.version = "1.3.0";
    Object.assign(d130.paths["/public/products"].get, { "x-version": "1.3.0", deprecated: true, "x-changes": ["Dùng GET /products?status=active thay thế."] });
    expect((await release(store, d130)).lines).toEqual(["DEPRECATED GET /public/products 1.3.0"]);

    // 2.0.0: gỡ (vẫn giữ trong file) → breaking.
    const d200 = structuredClone(d130);
    d200.info.version = "2.0.0";
    Object.assign(d200.paths["/public/products"].get, { "x-version": "2.0.0", "x-removed": true, "x-changes": ["Đã gỡ."] });
    expect((await release(store, d200)).lines).toEqual(["REMOVED! GET /public/products 2.0.0"]);
  });
});
