import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.11", "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
  },
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { addLibraryLetters, addMissingLetters, deleteLetter, importLetters, saveLetter } from "./actions";
import { letterByNumber, letterOfDay, recentLetters } from "./service";
import { letterIndexFor } from "./model";
import { LETTER_LIBRARY } from "./library";
import { LEGACY_SAMPLES } from "./legacy-samples";

const tag = `lt${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const ids: string[] = [];
let saved: Awaited<ReturnType<typeof db.letter.findMany>> = [];
let savedFlag: Awaited<ReturnType<typeof db.toolSetting.findUnique>> = null;

async function loginAs(who: string) {
  jar.clear();
  await resetRateLimits();
  await login(null, form({ email: email(who), password: PASSWORD })).catch(() => {});
}

beforeAll(async () => {
  saved = await db.letter.findMany();
  savedFlag = await db.toolSetting.findUnique({ where: { tool_key: { tool: "letters", key: "SEEDED" } } });
  await db.letter.deleteMany();
  await db.toolSetting.deleteMany({ where: { tool: "letters" } });
  ids.push((await db.user.create({ data: { email: email("admin"), name: "Admin", passwordHash: await hashPassword(PASSWORD), systemRole: "SUPER_ADMIN" } })).id);
  ids.push((await db.user.create({ data: { email: email("user"), name: "Người dùng", passwordHash: await hashPassword(PASSWORD), systemRole: "USER" } })).id);
});

afterAll(async () => {
  await db.letter.deleteMany();
  await db.toolSetting.deleteMany({ where: { tool: "letters" } });
  if (saved.length) await db.letter.createMany({ data: saved });
  if (savedFlag) await db.toolSetting.create({ data: savedFlag });
  await db.auditLog.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("thư mỗi ngày", () => {
  it("lần đầu mở: Hub tự nạp đủ bộ 999 thư của mình, và chỉ nạp một lần", async () => {
    expect(await db.letter.count()).toBe(0);
    const letter = await letterOfDay(new Date("2026-12-18T00:00:00Z"));
    expect(letter).not.toBeNull();
    expect(await db.letter.count()).toBe(LETTER_LIBRARY.length);
    expect((await db.letter.findFirstOrThrow({ orderBy: { number: "asc" } })).title).toBe(LETTER_LIBRARY[0].title);
    // gọi lại không nạp thêm
    await recentLetters();
    expect(await db.letter.count()).toBe(LETTER_LIBRARY.length);
    // xóa hết rồi mở lại: bộ thư KHÔNG tự quay lại (quản trị viên đã chủ động xóa)
    await db.letter.deleteMany();
    expect(await letterOfDay()).toBeNull();
    expect(await db.letter.count()).toBe(0);
  });

  it("người không phải Super Admin không thêm, xóa hay nhập thư được", async () => {
    await loginAs("user");
    expect(await saveLetter(null, form({ title: "x", body: "Nội dung thư đủ dài để hợp lệ.", author: "", active: "on" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await importLetters(form({ text: "Nội dung thư đủ dài để hợp lệ.", rights: "on" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await addLibraryLetters()).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await db.letter.count()).toBe(0);
  });

  it("nhập hàng loạt đòi xác nhận quyền sử dụng nội dung", async () => {
    await loginAs("admin");
    const r = await importLetters(form({ text: "Một bức thư có nội dung đủ dài để hợp lệ." }));
    expect(r).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await db.letter.count()).toBe(0);
  });

  it("nhập hàng loạt đánh số liên tiếp và báo thư bị bỏ qua", async () => {
    const text = "# Thư A\nNội dung thư A đủ dài để hợp lệ nhé.\n---\n# Thư B\nNội dung thư B cũng đủ dài để hợp lệ.\n---\nNgắn";
    const r = await importLetters(form({ text, rights: "on" }));
    expect(r).toMatchObject({ ok: true, data: { added: 2, skipped: [expect.stringContaining("quá ngắn")] } });
    const all = await db.letter.findMany({ orderBy: { number: "asc" } });
    expect(all.map((l) => [l.number, l.title])).toEqual([[1, "Thư A"], [2, "Thư B"]]);
    // nhập tiếp thì nối số thứ tự
    await importLetters(form({ text: "Thư thứ ba có nội dung đủ dài để hợp lệ.", rights: "on" }));
    expect((await db.letter.findMany({ orderBy: { number: "desc" }, take: 1 }))[0].number).toBe(3);
  });

  it("thư của ngày đúng quy tắc quay vòng và chỉ tính thư đang bật", async () => {
    const day = new Date("2026-12-18T00:00:00Z");
    const letter = await letterOfDay(day);
    expect(letter?.number).toBe(letterIndexFor(day, 3) + 1);
    const next = await letterOfDay(new Date("2026-12-19T00:00:00Z"));
    expect(next?.number).toBe((letter!.number % 3) + 1);

    // ẩn một thư: vòng chỉ còn 2 thư, thư ẩn không bao giờ hiện
    const hidden = await db.letter.findFirstOrThrow({ where: { number: 2 } });
    await db.letter.update({ where: { id: hidden.id }, data: { active: false } });
    for (let i = 0; i < 6; i++) expect((await letterOfDay(new Date(day.getTime() + i * 86_400_000)))?.number).not.toBe(2);
    expect(await letterByNumber(2)).toBeNull();
    expect((await letterByNumber(1))?.title).toBe("Thư A");
  });

  it("thư các ngày trước không trùng nhau và không có thư hôm nay", async () => {
    const today = new Date("2026-12-18T00:00:00Z");
    const recent = await recentLetters(6, today);
    const numbers = recent.map((r) => r.letter.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.length).toBeLessThanOrEqual(2);
  });

  it("sửa và xóa thư; bộ thư của Hub chỉ nạp lại khi danh sách trống", async () => {
    const l = await db.letter.findFirstOrThrow({ where: { number: 1 } });
    expect(await saveLetter(l.id, form({ title: "Đã sửa", body: "Nội dung đã sửa vẫn đủ dài.", author: "Tôi", active: "on" }))).toMatchObject({ ok: true });
    expect((await db.letter.findUniqueOrThrow({ where: { id: l.id } })).author).toBe("Tôi");
    expect(await saveLetter(l.id, form({ title: "", body: "ngắn", author: "", active: "on" }))).toMatchObject({ ok: false });
    expect(await addLibraryLetters()).toMatchObject({ ok: false, error: { code: "CONFLICT" } });

    await db.letter.deleteMany();
    const added = await addLibraryLetters();
    expect(added).toMatchObject({ ok: true, data: 999 });
    const one = await db.letter.findFirstOrThrow();
    expect(await deleteLetter(one.id)).toMatchObject({ ok: true });
    expect(await db.letter.count()).toBe(998);
  });
});

describe("nâng cấp từ bộ 30 thư mẫu cũ", () => {
  const reset = async () => {
    await db.letter.deleteMany();
    await db.toolSetting.deleteMany({ where: { tool: "letters" } });
  };
  const loadLegacy = () => db.letter.createMany({ data: LEGACY_SAMPLES.map((l, i) => ({ number: i + 1, title: l.title, body: l.body })) });

  it("30 thư mẫu cũ còn nguyên bản thì được thay bằng bộ đầy đủ", async () => {
    await reset();
    await loadLegacy();
    expect(await db.letter.count()).toBe(30);
    expect(await letterOfDay()).not.toBeNull();
    expect(await db.letter.count()).toBe(LETTER_LIBRARY.length);
    expect((await db.letter.findFirstOrThrow({ orderBy: { number: "asc" } })).title).toBe(LETTER_LIBRARY[0].title);
    // chạy lại không nạp thêm hay đổi gì
    await letterOfDay();
    expect(await db.letter.count()).toBe(LETTER_LIBRARY.length);
  });

  it("đã sửa dù một chữ thì giữ nguyên, không thay gì cả", async () => {
    await reset();
    await loadLegacy();
    const one = await db.letter.findFirstOrThrow({ orderBy: { number: "asc" } });
    await db.letter.update({ where: { id: one.id }, data: { body: `${one.body} Tôi đã sửa.` } });
    await letterOfDay();
    expect(await db.letter.count()).toBe(30);
    expect((await db.letter.findUniqueOrThrow({ where: { id: one.id } })).body).toContain("Tôi đã sửa.");
  });

  it("đã thêm thư riêng thì giữ nguyên; nút thêm thư còn thiếu nối vào cuối mà không đụng thư cũ", async () => {
    await reset();
    await loadLegacy();
    await db.letter.create({ data: { number: 31, title: "Thư riêng của tôi", body: "Đây là thư tôi tự viết cho mình, rất riêng." } });
    await letterOfDay();
    expect(await db.letter.count()).toBe(31);

    await loginAs("admin");
    const r = await addMissingLetters();
    expect(r).toMatchObject({ ok: true });
    const titles = (await db.letter.findMany({ select: { title: true } })).map((l) => l.title);
    expect(new Set(titles).size).toBe(titles.length); // không tạo thư trùng
    expect(titles).toContain("Thư riêng của tôi");
    // 30 thư mẫu cũ có 7 thư không nằm trong bộ mới, nên tổng = bộ mới + 7 thư cũ đó + 1 thư riêng
    const legacyOnly = LEGACY_SAMPLES.filter((l) => !LETTER_LIBRARY.some((m) => m.title === l.title)).length;
    expect(await db.letter.count()).toBe(LETTER_LIBRARY.length + legacyOnly + 1);
    expect((await db.letter.findMany({ orderBy: { number: "desc" }, take: 1 }))[0].number).toBe(await db.letter.count());
    // bấm lần nữa: đã đủ
    expect(await addMissingLetters()).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    await loginAs("user");
    expect(await addMissingLetters()).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });
});

