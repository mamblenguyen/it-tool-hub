import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { db } from "@/core/db";
import { createApiKey, isInternalRequest, requireAutomation } from "@/core/automation";
import { resetRateLimits } from "@/core/rate-limit";
import { COL, planRow, publishTime, saveDraft, STATUS, type Row } from "./content";
import { findPost } from "./queries";
import { moneyAmounts, seoIssues, unknownPrices } from "./seo";

const tag = `blog${Date.now().toString(36)}`;
let planId = "";

const body = (extra = "") =>
  `Cách nhắc ngày giỗ ${tag} trên điện thoại rất đơn giản.\n\n## Vì sao\n\n${"nội dung ".repeat(300)}\n\n## Cách làm\n\n${"hướng dẫn ".repeat(300)}\n\n${extra}`;
const gemini = (content: string) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify({ title: `Nhắc ngày giỗ ${tag} trên điện thoại`, description: "Hướng dẫn nhắc ngày giỗ theo âm lịch trên điện thoại để gia đình không bỏ lỡ, thiết lập một lần dùng lâu dài cho cả nhà.", content }) }] } }],
});
const row = (over: Record<string, unknown> = {}): Row => ({ row_number: 2, [COL.topic]: `Nhắc giỗ ${tag}`, [COL.keyword]: "nhắc ngày giỗ", [COL.notes]: "", [COL.status]: "", ...over });

beforeAll(async () => {
  planId = (await db.plan.create({ data: { name: `Gói ${tag}`, priceMonthly: 123_000, priceYearly: 1_230_000, tools: ["reminders"] } })).id;
});

afterAll(async () => {
  await db.post.deleteMany({ where: { title: { contains: tag } } });
  await db.plan.deleteMany({ where: { id: planId } });
  await db.toolSetting.deleteMany({ where: { tool: "automation" } });
  await db.$disconnect();
});

describe("kiểm tra số liệu và SEO", () => {
  it("đọc được các kiểu viết tiền và bỏ qua số không phải tiền", () => {
    expect(moneyAmounts("49.000đ, 49.000 ₫, 49k, 49 nghìn, 1,99 triệu, 1.990.000 VND")).toEqual([49_000, 49_000, 49_000, 49_000, 1_990_000, 1_990_000]);
    expect(moneyAmounts("năm 2026, 10 người, 7 ngày, 12/3, 100%")).toEqual([]);
    expect(unknownPrices({ title: "Giá 49k", description: "", content: "chia 3đ, 5 đợt" }, [49_000])).toEqual([]);
    expect(unknownPrices({ title: "Giá 49k", description: "", content: "chỉ 29.000đ hôm nay, bản miễn phí 0đ" }, [49_000])).toEqual([29_000]);
  });

  it("báo các điểm SEO chưa đạt", () => {
    expect(seoIssues({ title: "Ngắn", description: "ngắn", keyword: "từ khóa", content: "# H1\nít chữ" }).length).toBeGreaterThanOrEqual(5);
  });

  it("ngày đăng theo giờ Việt Nam", () => {
    expect(publishTime("12/03/2027")?.toISOString()).toBe("2027-03-12T01:00:00.000Z");
    expect(publishTime("31/02/2027")).toBeNull();
    expect(publishTime("ngày mai")).toBeNull();
  });
});

describe("quy trình sheet → nháp → duyệt → đăng", () => {
  let id = "";

  it("dòng mới: Hub đưa yêu cầu cho Gemini kèm giá thật", async () => {
    const r = await planRow(row(), "gemini-test");
    expect(r.action).toBe("generate");
    expect(r.gemini?.url).toContain("gemini-test:generateContent");
    expect(JSON.stringify(r.gemini?.body)).toContain("123.000");
    expect((await planRow(row({ [COL.status]: STATUS.waiting }), "m")).action).toBe("skip");
    expect((await planRow(row({ [COL.topic]: "" }), "m")).action).toBe("skip");
  });

  it("lỗi Gemini được ghi vào sheet", async () => {
    const r = await saveDraft(row(), { error: { message: "quota" } });
    expect(r).toMatchObject({ action: "update", [COL.status]: STATUS.error });
  });

  it("bản nháp chưa công khai; giá bịa thì bị cảnh báo và không đăng được", async () => {
    const draft = await saveDraft(row(), gemini(body("Chỉ 99.000đ mỗi tháng.")));
    expect(draft[COL.status]).toBe(STATUS.waiting);
    expect(String(draft[COL.system])).toContain("99.000");
    id = String(draft[COL.id]);
    const post = await db.post.findUniqueOrThrow({ where: { id } });
    expect(post.status).toBe("DRAFT");
    expect(await findPost(post.slug)).toBeNull();

    const refused = await planRow(row({ ...draft, [COL.status]: STATUS.approved }), "m");
    expect(refused[COL.status]).toBe(STATUS.error);
    expect((await db.post.findUniqueOrThrow({ where: { id } })).status).toBe("DRAFT");
  });

  it("sửa đúng giá rồi duyệt thì đăng; ngày tương lai thì chưa hiện", async () => {
    const approved = row({ [COL.id]: id, [COL.status]: STATUS.approved, [COL.content]: body("Chỉ 123.000đ mỗi tháng."), [COL.date]: "01/01/2099" });
    const r = await planRow(approved, "m");
    expect(r[COL.status]).toBe(STATUS.published);
    const post = await db.post.findUniqueOrThrow({ where: { id } });
    expect(post.status).toBe("PUBLISHED");
    expect(await findPost(post.slug)).toBeNull();
    await db.post.update({ where: { id }, data: { publishedAt: new Date(Date.now() - 1000) } });
    expect((await findPost(post.slug))?.id).toBe(id);
    // soạn lại không được ghi đè bài đã đăng
    expect((await saveDraft(row({ [COL.id]: id }), gemini(body())))[COL.status]).toBe(STATUS.error);
  });
});

describe("cổng cho n8n", () => {
  const req = (headers: Record<string, string>) => new Request("http://x/api", { headers });

  it("chỉ coi là nội bộ khi gọi thẳng trong máy chủ, không qua tên miền", () => {
    expect(isInternalRequest(req({ host: "172.18.0.1:3000", "x-forwarded-for": "::ffff:172.18.0.4" }))).toBe(true);
    expect(isInternalRequest(req({ host: "mamblezone.click", "x-forwarded-for": "203.0.113.5" }))).toBe(false);
    expect(isInternalRequest(req({ host: "mamblezone.click", "x-forwarded-for": "172.18.0.3" }))).toBe(false);
    expect(isInternalRequest(req({ host: "172.18.0.1:3000", "x-forwarded-for": "8.8.8.8" }))).toBe(false);
  });

  it("cần đúng khóa; cổng nội bộ không mở cho bên ngoài dù đúng khóa", async () => {
    await resetRateLimits();
    await expect(requireAutomation(req({ authorization: "Bearer x" }))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    const key = await createApiKey();
    await requireAutomation(req({ authorization: `Bearer ${key}` }));
    await requireAutomation(req({ authorization: `Bearer ${key}`, host: "127.0.0.1:3000" }), { internalOnly: true });
    await expect(requireAutomation(req({ authorization: `Bearer ${key}`, host: "mamblezone.click", "x-forwarded-for": "203.0.113.5" }), { internalOnly: true })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await db.toolSetting.findFirstOrThrow({ where: { tool: "automation", key: "API_KEY_HASH" } })).value).not.toContain(key);
  });
});
