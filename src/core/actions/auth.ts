"use server";

import { redirect } from "next/navigation";
import { db } from "@/core/db";
import { hashPassword, needsRehash, verifyPassword } from "@/core/auth/password";
import { clientIp, createSession, destroySession } from "@/core/auth/session";
import { AppError, fail } from "@/core/errors";
import { clearRateLimit, rateLimit } from "@/core/rate-limit";
import { audit } from "@/core/audit";
import { useSecondFactor as checkSecondFactor } from "@/core/auth/two-factor";
import { loginSchema, parseInput } from "@/core/validation";

// Valid-shaped hash of nothing, so unknown emails cost the same as wrong passwords (timing safe).
const DUMMY_HASH = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(64).toString("base64")}`;

/** Only same-site relative paths are accepted, to avoid open redirects. */
function safeNext(v: FormDataEntryValue | null): string {
  const n = typeof v === "string" ? v : "";
  return n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : "/";
}

export async function login(_prev: unknown, fd: FormData) {
  let target = "/";
  try {
    const ip = await clientIp();
    await rateLimit(`login:ip:${ip}`, 20, 15 * 60_000);
    const input = parseInput(loginSchema, { email: fd.get("email"), password: fd.get("password") });
    await rateLimit(`login:email:${input.email}`, 5, 15 * 60_000);

    const user = await db.user.findUnique({ where: { email: input.email } });
    const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.active) {
      await audit(null, "auth.login_failed", "User", user?.id ?? null, { email: input.email });
      throw new AppError("UNAUTHENTICATED", user && ok && !user.active ? "Tài khoản đã bị khóa. Liên hệ quản trị viên." : "Email hoặc mật khẩu không đúng");
    }
    await clearRateLimit(`login:email:${input.email}`);
    // chỉ hỏi mã sau khi mật khẩu đúng: người ngoài không biết tài khoản nào bật 2 lớp
    if ((await db.twoFactor.findUnique({ where: { userId: user.id }, select: { enabled: true } }))?.enabled) {
      const code = String(fd.get("code") ?? "").trim();
      if (!code) throw new AppError("VALIDATION", "Nhập mã 6 số trong ứng dụng xác thực", { code: "required" });
      await rateLimit(`2fa:${user.id}`, 5, 15 * 60_000);
      const used = await checkSecondFactor(user.id, code);
      if (!used) {
        await audit(null, "auth.2fa_failed", "User", user.id);
        throw new AppError("VALIDATION", "Mã không đúng hoặc đã dùng rồi", { code: "invalid" });
      }
      await clearRateLimit(`2fa:${user.id}`);
      if (used === "recovery") await audit(user.id, "auth.2fa_recovery_used", "User", user.id);
    }
    // Accounts imported from OurTask use bcrypt: upgrade to scrypt now that we know the password.
    await db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(input.password) } : {}) },
    });
    await createSession(user.id);
    await audit(user.id, "auth.login", "User", user.id);
    target = safeNext(fd.get("next"));
    if (user.mustChangePassword) target = `/account?force=1&next=${encodeURIComponent(target)}`;
  } catch (e) {
    return fail(e);
  }
  redirect(target);
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
