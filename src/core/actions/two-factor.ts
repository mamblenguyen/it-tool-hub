"use server";

import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { audit } from "@/core/audit";
import { verifyPassword } from "@/core/auth/password";
import { currentSessionId, requireSuperAdmin, requireUser } from "@/core/auth/session";
import { hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret, otpauthUrl } from "@/core/auth/totp";
import { useSecondFactor as checkSecondFactor } from "@/core/auth/two-factor";
import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { serverSecret } from "@/core/secret";
import { openSecret, sealSecret } from "@/modules/backup/format";
import { run, str } from "./_util";

async function checkPassword(userId: string, password: string) {
  await rateLimit(`password:${userId}`, 10, 15 * 60_000);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new AppError("VALIDATION", "Mật khẩu không đúng", { password: "Mật khẩu không đúng" });
  }
}

/** Bước 1: xác nhận mật khẩu, tạo khóa mới và trả về mã QR. Chưa bật cho tới khi nhập đúng mã. */
export async function startTwoFactor(fd: FormData): Promise<ActionResult<{ qr: string; secret: string }>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    await checkPassword(me.id, str(fd, "password"));
    if ((await db.twoFactor.findUnique({ where: { userId: me.id } }))?.enabled) {
      throw new AppError("CONFLICT", "Đăng nhập 2 lớp đang bật");
    }
    const secret = newTotpSecret();
    const data = { secret: sealSecret(secret, serverSecret()), enabled: false, lastStep: 0, recovery: [] };
    await db.twoFactor.upsert({ where: { userId: me.id }, create: { userId: me.id, ...data }, update: data });
    return { qr: await QRCode.toDataURL(otpauthUrl(secret, me.email), { width: 220, margin: 1 }), secret };
  });
}

/** Bước 2: nhập mã từ điện thoại để bật. Trả về mã dự phòng (chỉ hiện một lần), đăng xuất thiết bị khác. */
export async function confirmTwoFactor(fd: FormData): Promise<ActionResult<string[]>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    await rateLimit(`2fa:${me.id}`, 5, 15 * 60_000);
    const row = await db.twoFactor.findUnique({ where: { userId: me.id } });
    if (!row || row.enabled) throw new AppError("CONFLICT", "Hãy bắt đầu lại từ đầu");
    const step = matchTotp(openSecret(row.secret, serverSecret()), str(fd, "code").replace(/\s/g, ""));
    if (step === null) throw new AppError("VALIDATION", "Mã không đúng. Kiểm tra giờ trên điện thoại rồi nhập mã mới.", { code: "Mã không đúng" });
    const codes = newRecoveryCodes();
    const keep = await currentSessionId();
    await db.$transaction([
      db.twoFactor.update({ where: { userId: me.id }, data: { enabled: true, lastStep: step, recovery: codes.map(hashRecoveryCode) } }),
      db.session.deleteMany({ where: { userId: me.id, ...(keep ? { id: { not: keep } } : {}) } }),
    ]);
    await audit(me.id, "auth.2fa_enabled", "User", me.id);
    revalidatePath("/account");
    return codes;
  });
}

/** Tắt: cần cả mật khẩu và một mã, để ai đó cầm được máy đang đăng nhập cũng không tắt được. */
export async function disableTwoFactor(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireUser();
    await checkPassword(me.id, str(fd, "password"));
    await rateLimit(`2fa:${me.id}`, 5, 15 * 60_000);
    if (!(await checkSecondFactor(me.id, str(fd, "code")))) {
      throw new AppError("VALIDATION", "Mã không đúng", { code: "Mã không đúng" });
    }
    await db.twoFactor.delete({ where: { userId: me.id } });
    await audit(me.id, "auth.2fa_disabled", "User", me.id);
    revalidatePath("/account");
  });
}
