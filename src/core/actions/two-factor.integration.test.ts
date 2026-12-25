import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory cookie jar standing in for Next's request-scoped cookies().
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "vitest" }),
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
import { SESSION_COOKIE } from "@/core/auth/session";
import { currentStep, totpCode } from "@/core/auth/totp";
import { resetRateLimits } from "@/core/rate-limit";
import { login } from "@/core/actions/auth";
import { confirmTwoFactor, disableTwoFactor, startTwoFactor } from "@/core/actions/two-factor";

const email = `tfa${Date.now().toString(36)}@test.local`;
const PASSWORD = "Correct-Horse-9";
let userId = "";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

/** login() kết thúc bằng redirect (ném lỗi) khi thành công */
const signIn = async (code?: string) => {
  jar.clear();
  try {
    return await login(null, form({ email, password: PASSWORD, ...(code ? { code } : {}) }));
  } catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) return { ok: true as const };
    throw e;
  }
};

beforeAll(async () => {
  const user = await db.user.create({ data: { email, name: "TFA", passwordHash: await hashPassword(PASSWORD), systemRole: "SUPER_ADMIN" } });
  userId = user.id;
});
beforeEach(resetRateLimits);
afterAll(async () => {
  await db.user.delete({ where: { id: userId } });
});

describe("đăng nhập 2 lớp", () => {
  it("bật, đăng nhập bằng mã, dùng mã dự phòng một lần, rồi tắt", async () => {
    expect(await signIn()).toEqual({ ok: true });

    const wrong = await startTwoFactor(form({ password: "sai-mat-khau" }));
    expect(wrong.ok).toBe(false);
    const setup = await startTwoFactor(form({ password: PASSWORD }));
    if (!setup.ok) throw new Error(setup.error.message);
    const row = await db.twoFactor.findUniqueOrThrow({ where: { userId } });
    expect(row.secret).not.toContain(setup.data.secret);
    // chưa xác nhận thì đăng nhập vẫn như cũ
    const cookie = jar.get(SESSION_COOKIE)!;
    expect(await signIn()).toEqual({ ok: true });
    jar.set(SESSION_COOKIE, cookie);

    const code = () => totpCode(setup.data.secret, currentStep());
    const first = code();
    const on = await confirmTwoFactor(form({ code: first }));
    if (!on.ok) throw new Error(on.error.message);
    expect(on.data).toHaveLength(8);
    expect(await db.session.count({ where: { userId } })).toBe(1);

    // đúng mật khẩu nhưng thiếu mã: hỏi mã, không tạo phiên
    const ask = await signIn();
    expect(ask).toMatchObject({ ok: false, error: { fields: { code: "required" } } });
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    // mã đã dùng khi bật không dùng lại được
    expect((await signIn(first)).ok).toBe(false);
    // mã của bước kế tiếp (trong khoảng cho phép) thì được
    await db.twoFactor.update({ where: { userId }, data: { lastStep: 0 } });
    expect(await signIn(code())).toEqual({ ok: true });

    expect(await signIn(on.data[0])).toEqual({ ok: true });
    expect((await signIn(on.data[0])).ok).toBe(false);
    expect((await db.twoFactor.findUniqueOrThrow({ where: { userId } })).recovery).toHaveLength(7);

    expect(await signIn(on.data[1])).toEqual({ ok: true });
    expect((await disableTwoFactor(form({ password: PASSWORD, code: "000000x" }))).ok).toBe(false);
    expect((await disableTwoFactor(form({ password: PASSWORD, code: on.data[2] }))).ok).toBe(true);
    expect(await signIn()).toEqual({ ok: true });
  });

  it("khóa sau 5 lần nhập sai mã", async () => {
    await db.twoFactor.create({ data: { userId, secret: "x", enabled: true } });
    for (let i = 0; i < 5; i++) {
      await db.rateLimit.deleteMany({ where: { key: { startsWith: "login:" } } });
      await signIn("123456");
    }
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "login:" } } });
    expect(await signIn("123456")).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
    await db.twoFactor.delete({ where: { userId } });
  });
});
