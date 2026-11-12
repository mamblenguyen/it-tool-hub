"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/core/db";
import { hashPassword, verifyPassword } from "@/core/auth/password";
import { currentSessionId, requireUser } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { rateLimit } from "@/core/rate-limit";
import { changePasswordSchema, parseInput } from "@/core/validation";
import { run, str } from "./_util";

/** Changes the signed-in user's password and signs out every other device. */
export async function changePassword(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireUser();
    await rateLimit(`password:${me.id}`, 10, 15 * 60_000);
    const input = parseInput(changePasswordSchema, { current: str(fd, "current"), next: str(fd, "next"), confirm: str(fd, "confirm") });
    const user = await db.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await verifyPassword(input.current, user.passwordHash))) {
      throw new AppError("VALIDATION", "Mật khẩu hiện tại không đúng", { current: "Mật khẩu hiện tại không đúng" });
    }
    const keep = await currentSessionId();
    await db.$transaction([
      db.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(input.next), mustChangePassword: false } }),
      db.session.deleteMany({ where: { userId: me.id, ...(keep ? { id: { not: keep } } : {}) } }),
    ]);
    await audit(me.id, "auth.password_changed", "User", me.id);
    revalidatePath("/account");
  });
}

/** Signs out every session of the current user except this one. */
export async function signOutOtherDevices(): Promise<ActionResult<number>> {
  return run(async () => {
    const me = await requireUser();
    const keep = await currentSessionId();
    const r = await db.session.deleteMany({ where: { userId: me.id, ...(keep ? { id: { not: keep } } : {}) } });
    await audit(me.id, "session.revoke_others", "User", me.id, { count: r.count });
    revalidatePath("/account");
    return r.count;
  });
}
