import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contentFromOp, parseOpenApi, parseSpecText, planChange, type ExistingState } from "@/modules/docs/services/openapi";

/**
 * Replays the MAU-PHIEN-BAN-1 … 5 sample files through the same decision function the import uses
 * (planChange), with an in-memory store instead of the database. Each step checks the result its file promises
 * in its header comment, so the samples and the rules can not drift apart.
 */
const dir = path.resolve(__dirname, "../../../../samples");
const FILES = [
  "MAU-PHIEN-BAN-1-ban-dau.openapi.yaml",
  "MAU-PHIEN-BAN-2-them-moi-va-cap-nhat.openapi.yaml",
  "MAU-PHIEN-BAN-3-deprecated-va-go-bo.openapi.yaml",
  "MAU-PHIEN-BAN-4-sua-nho-giu-version.openapi.yaml",
  "MAU-PHIEN-BAN-5-nhieu-module-mot-file.openapi.yaml",
];

type Row = ExistingState & { module: string };

async function replay(store: Map<string, Row>, file: string, firstLoad = false) {
  const spec = await parseOpenApi(parseSpecText(readFileSync(path.join(dir, file), "utf8"), file).doc);
  const lines: string[] = [];
  const notes: Record<string, string[]> = {};
  for (const op of spec.operations) {
    const key = `${op.method} ${op.path}`;
    const existing = store.get(key);
    const plan = planChange(existing, op, op.version ?? spec.version, firstLoad);
    if (plan.action === "unchanged") {
      if (plan.baseline) existing!.versionLabel = plan.baseline;
      lines.push(`= ${key}`);
      continue;
    }
    if (plan.action === "update") {
      store.set(key, { content: contentFromOp(op), versionLabel: plan.version, pastLabels: [...existing!.pastLabels, existing!.versionLabel], changeKind: plan.kind, module: existing!.module });
      lines.push(`${plan.kind}${plan.breaking ? "!" : ""} ${key} ${plan.version}`);
    } else {
      store.set(key, { content: contentFromOp(op), versionLabel: plan.version, pastLabels: [], changeKind: plan.kind, module: op.tags[0] });
      lines.push(`${plan.kind} ${key} ${plan.version}`);
    }
    notes[key] = plan.notes.map((n) => `${n.breaking ? "!" : ""}${n.text}`);
  }
  return { lines, notes };
}

describe("MAU-PHIEN-BAN sample series", () => {
  it("every file parses and carries the module / version hints it documents", async () => {
    for (const f of FILES) {
      const spec = await parseOpenApi(parseSpecText(readFileSync(path.join(dir, f), "utf8"), f).doc);
      expect(spec.operations.length).toBeGreaterThan(0);
      expect(spec.operations.every((o) => o.path.startsWith("/demo/"))).toBe(true); // never touches real APIs
    }
    const five = await parseOpenApi(parseSpecText(readFileSync(path.join(dir, FILES[4]), "utf8"), FILES[4]).doc);
    expect(five.operations.map((o) => `${o.method} ${o.path} ${o.version}`)).toEqual([
      "GET /demo/partners 1.4.0", // x-version of the endpoint wins
      "PATCH /demo/partners/{partner} 1.3.0", // x-version of the tag
      "GET /demo/payments 2.0.0",
      "POST /demo/payments 2.0.0",
    ]);
  });

  it("steps 1 → 5 give exactly the results described in each file", async () => {
    const store = new Map<string, Row>();

    const s1 = await replay(store, FILES[0], true);
    expect(s1.lines).toEqual([
      "INITIAL GET /demo/partners 1.0.0",
      "INITIAL POST /demo/partners 1.0.0",
      "INITIAL GET /demo/partners/{partner} 1.0.0",
      "INITIAL DELETE /demo/partners/{partner} 1.0.0",
      "INITIAL GET /demo/partners/{partner}/contracts 1.0.0",
    ]);

    const s2 = await replay(store, FILES[1]);
    expect(s2.lines).toEqual([
      "UPDATED GET /demo/partners 1.1.0",
      "UPDATED! POST /demo/partners 1.1.0",
      "= GET /demo/partners/{partner}",
      "NEW GET /demo/partners/{partner}/share-links 1.1.0",
      "NEW POST /demo/partners/{partner}/share-links 1.1.0",
    ]);
    expect(s2.notes["GET /demo/partners"]).toEqual([
      "Hồ sơ do Super Admin tạo có review_exempt = true: ẩn nút Gửi duyệt / Duyệt hồ sơ.",
      "Response 200: thêm field `data[].review_exempt`",
    ]);
    expect(s2.notes["POST /demo/partners"]).toEqual(["!Request body: thêm field bắt buộc `type`"]);

    const s3 = await replay(store, FILES[2]);
    expect(s3.lines).toEqual([
      "UPDATED! GET /demo/partners/{partner} 1.2.0",
      "REMOVED! DELETE /demo/partners/{partner} 1.2.0",
      "DEPRECATED GET /demo/partners/{partner}/contracts 1.2.0",
    ]);
    expect(s3.notes["GET /demo/partners/{partner}"]).toEqual([
      "Thêm tham số `include` (query, không bắt buộc)",
      "Response 200: thêm field `contact`",
      "!Response 200: bỏ field `phone`",
    ]);
    expect(s3.notes["DELETE /demo/partners/{partner}"]).toEqual(["!Endpoint đã bị gỡ: ngừng gọi API này", "Không còn xóa đối tác. Dùng chức năng Tạm dừng hợp tác thay thế."]);
    expect(s3.notes["GET /demo/partners/{partner}/contracts"]).toEqual([
      "Dùng GET /demo/partners/{partner}/share-links để lấy link tải hợp đồng.",
      "Đánh dấu deprecated: nên chuyển sang API thay thế",
    ]);

    const s4 = await replay(store, FILES[3]);
    expect(s4.lines).toEqual(["UPDATED GET /demo/partners/{partner} 1.2.1", "UPDATED GET /demo/partners/{partner}/share-links 1.2.0"]);
    expect(s4.notes["GET /demo/partners/{partner}"]).toEqual(["Cập nhật mô tả"]);
    expect(s4.notes["GET /demo/partners/{partner}/share-links"]).toEqual(["Cập nhật ví dụ / chi tiết nhỏ trong tài liệu"]);
    // the same file again changes nothing
    expect((await replay(store, FILES[3])).lines).toEqual(["= GET /demo/partners/{partner}", "= GET /demo/partners/{partner}/share-links"]);

    const s5 = await replay(store, FILES[4]);
    expect(s5.lines).toEqual([
      "UPDATED GET /demo/partners 1.4.0",
      "NEW PATCH /demo/partners/{partner} 1.3.0",
      "NEW GET /demo/payments 2.0.0",
      "NEW POST /demo/payments 2.0.0",
    ]);
    expect(store.get("GET /demo/payments")!.module).toBe("Mẫu phiên bản · Thanh toán");
  });

  it("an endpoint that was removed and comes back is reported as restored", async () => {
    const store = new Map<string, Row>();
    await replay(store, FILES[0], true);
    await replay(store, FILES[2]);
    expect(store.get("DELETE /demo/partners/{partner}")!.changeKind).toBe("REMOVED");
    const back = await replay(store, FILES[0]); // file 1 lists DELETE without x-removed
    expect(back.lines).toContain("UPDATED DELETE /demo/partners/{partner} 1.2.1");
    expect(back.notes["DELETE /demo/partners/{partner}"]).toEqual(["Endpoint được dùng lại (trước đó đã gỡ)"]);
  });
});

describe("v1 → v2 update flow", () => {
  it("MAU-CAP-NHAT-1 → 2: updated endpoints move to v2.0.0, new ones join the same module", async () => {
    const store = new Map<string, Row>();
    const s1 = await replay(store, "MAU-CAP-NHAT-1-v1-ban-dau.openapi.yaml", true);
    expect(s1.lines.every((l) => l.startsWith("INITIAL") && l.endsWith(" 1.0.0"))).toBe(true);
    const s2 = await replay(store, "MAU-CAP-NHAT-2-v2-cap-nhat.openapi.yaml");
    expect(s2.lines).toEqual([
      "UPDATED GET /demo/partners/{partner}/contract 2.0.0",
      "UPDATED! POST /demo/partners/{partner}/contract/send 2.0.0",
      "UPDATED POST /demo/partners/{partner}/contract/platform-sign 2.0.0",
      "NEW GET /demo/partners/{partner}/contract/share-links 2.0.0",
      "NEW POST /demo/partners/{partner}/contract/share-links 2.0.0",
    ]);
    expect(s2.notes["GET /demo/partners/{partner}/contract"]).toEqual([
      "Hồ sơ review_exempt: can_create_contract = true ngay sau khi tạo đối tác.",
      "Cập nhật mô tả",
      "Response 200: thêm field `data.review_exempt`",
    ]);
    expect(s2.notes["POST /demo/partners/{partner}/contract/send"]).toEqual(["Bắt buộc gửi channel (email hoặc zalo).", "!Request body: thêm field bắt buộc `channel`"]);
    expect(s2.notes["POST /demo/partners/{partner}/contract/platform-sign"]).toEqual(["Hồ sơ review_exempt ký được ngay, không còn trả 422.", "Bỏ response 422"]);
    expect(new Set([...store.values()].map((r) => r.module))).toEqual(new Set(["Mẫu cập nhật · Hợp đồng"]));
  });

  it("365home v1 → v2 (Đối tác, hợp đồng): 27 updated to v2.0.0 and 4 new share-link endpoints, all in module 14", async () => {
    const store = new Map<string, Row>();
    await replay(store, "365home-phien-ban/365home-v1-ban-dau.openapi.yaml", true);
    const s2 = await replay(store, "365home-phien-ban/365home-v2-doi-tac-hop-dong.openapi.yaml");
    expect(s2.lines.filter((l) => /^UPDATED!? .* 2\.0\.0$/.test(l))).toHaveLength(27);
    expect(s2.lines.filter((l) => l.startsWith("NEW ")).map((l) => l.replace(/^NEW /, ""))).toEqual([
      "GET /admin/partners/{partner}/contract/share-links 2.0.0",
      "POST /admin/partners/{partner}/contract/share-links 2.0.0",
      "GET /admin/partners/{partner}/contract/share-links/{link}/accesses 2.0.0",
      "DELETE /admin/partners/{partner}/contract/share-links/{link} 2.0.0",
    ]);
    const moduleTag = "ADMIN · 14 Đối tác, hợp đồng & gói dịch vụ";
    expect(store.get("GET /admin/partners/{partner}/contract/share-links")!.module).toBe(moduleTag);
    expect(s2.notes["POST /admin/partners"][0]).toBe("`verification_status` khi tạo: `pending` → `approved` (Homestay, Super Admin).");
  });
});

describe("365home v2.1.0: Tiến lên & điểm game", () => {
  it("38 new endpoints at v2.1.0 (a minor: nothing breaks), all in the existing module 13 (CLIENT / ADMIN), nothing else touched", async () => {
    const store = new Map<string, Row>();
    await replay(store, "365home-phien-ban/365home-v1-ban-dau.openapi.yaml", true);
    await replay(store, "365home-phien-ban/365home-v2-doi-tac-hop-dong.openapi.yaml");
    const modulesBefore = new Set([...store.values()].map((r) => r.module));
    const s3 = await replay(store, "365home-phien-ban/365home-v2.1-tien-len-diem-game.openapi.yaml");
    expect(s3.lines).toHaveLength(38);
    expect(s3.lines.every((l) => l.startsWith("NEW ") && l.endsWith(" 2.1.0"))).toBe(true);
    const added = s3.lines.map((l) => store.get(l.replace(/^NEW /, "").replace(/ 2.1.0$/, ""))!);
    expect(added.filter((r) => r.module === "CLIENT · 13 Mini game, điểm danh & giới thiệu")).toHaveLength(25);
    expect(added.filter((r) => r.module === "ADMIN · 13 Mini game, điểm danh & giới thiệu")).toHaveLength(13);
    expect(new Set([...store.values()].map((r) => r.module))).toEqual(modulesBefore); // no new module
  });
});
