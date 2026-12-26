import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
  },
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { loadCloudSave, pushCloudSave } from "./cloud-actions";
import { newSave, type SaveData } from "./storage/save-schema";

const tag = `wq${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
const email = (k: string) => `${tag}-${k}@test.local`;
const ids: Record<string, string> = {};

async function loginAs(who: "player" | "outsider") {
  jar.clear();
  await resetRateLimits();
  const fd = new FormData();
  fd.set("email", email(who));
  fd.set("password", PASSWORD);
  await login(null, fd).catch(() => {});
}

const save = (savedAt: string, level: number): SaveData => ({ ...newSave("Lan"), savedAt, player: { name: "Lan", level, exp: 0, gold: 0 } });
const ok = <T,>(r: { ok: boolean; data?: T }) => {
  expect(r.ok).toBe(true);
  return r.data as T;
};

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  ids.player = (await db.user.create({ data: { email: email("player"), name: "player", passwordHash, toolAccess: { create: { tool: "word-quest", role: "PLAYER" } } } })).id;
  ids.outsider = (await db.user.create({ data: { email: email("outsider"), name: "outsider", passwordHash, toolAccess: { create: { tool: "docs", role: "REVIEWER" } } } })).id;
});
afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});

describe("bản lưu Word Quest theo tài khoản", () => {
  it("điện thoại lưu, máy tính đọc được đúng bản đó", async () => {
    await loginAs("player");
    expect(ok(await loadCloudSave())).toBeNull();
    const phone = save("2026-12-01T00:00:00.000Z", 5);
    expect(ok(await pushCloudSave(JSON.stringify(phone), null))).toEqual({ status: "saved" });
    const onPc = JSON.parse(ok(await loadCloudSave())!) as SaveData;
    expect(onPc).toMatchObject({ savedAt: phone.savedAt, player: { level: 5 } });
  });

  it("lưu tiếp trên bản đã biết thì được, lưu dựa trên bản cũ thì nhận lại bản mới hơn (không ghi đè)", async () => {
    await loginAs("player");
    const next = save("2026-12-02T00:00:00.000Z", 6);
    expect(ok(await pushCloudSave(JSON.stringify(next), "2026-12-01T00:00:00.000Z"))).toEqual({ status: "saved" });

    // máy khác vẫn tưởng bản trên tài khoản là bản ngày 01
    const stale = ok(await pushCloudSave(JSON.stringify(save("2026-12-03T00:00:00.000Z", 2)), "2026-12-01T00:00:00.000Z"));
    expect(stale.status).toBe("conflict");
    expect(JSON.parse((stale as { cloud: string }).cloud)).toMatchObject({ savedAt: next.savedAt, player: { level: 6 } });

    // máy chưa từng đồng bộ cũng không tạo đè được
    expect(ok(await pushCloudSave(JSON.stringify(save("2026-12-04T00:00:00.000Z", 1)), null)).status).toBe("conflict");
    expect(JSON.parse(ok(await loadCloudSave())!)).toMatchObject({ player: { level: 6 } });
  });

  it("từ chối bản lưu sai cấu trúc", async () => {
    await loginAs("player");
    const r = await pushCloudSave(JSON.stringify({ version: 2, savedAt: "x", player: { level: 0 } }), "2026-12-02T00:00:00.000Z");
    expect(r.ok).toBe(false);
    expect((await pushCloudSave("{not json", null)).ok).toBe(false);
  });

  it("người không có quyền dùng Word Quest không đọc, không ghi được", async () => {
    await loginAs("outsider");
    expect((await loadCloudSave()).ok).toBe(false);
    expect((await pushCloudSave(JSON.stringify(save("2026-12-05T00:00:00.000Z", 3)), null)).ok).toBe(false);
    const row = await db.userToolData.findUnique({ where: { userId_tool_key: { userId: ids.outsider, tool: "word-quest", key: "save" } } });
    expect(row).toBeNull();
  });
});
