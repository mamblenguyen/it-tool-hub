"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/core/db";
import { mapDbError } from "@/core/db-errors";
import { hashPassword } from "@/core/auth/password";
import { clientIp, createSession, requireSuperAdmin, requireUser } from "@/core/auth/session";
import { AppError, fail, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { audit } from "@/core/audit";
import { emailSchema, newPasswordSchema, parseInput } from "@/core/validation";
import { getBillingSettings, signupOpen, syncWorkspaceAccess } from "@/core/billing";
import { FREE_MAX_MEMBERS } from "@/core/billing-model";
import { run, str } from "./_util";

const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/team");
  revalidatePath("/donate");
};

/* ================= Người dùng đăng ký ================= */

const registerSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc").max(120),
  email: emailSchema,
  password: newPasswordSchema,
  accept: z.literal("on", { message: "Bạn cần đồng ý với điều khoản" }),
});

/** Tự đăng ký miễn phí: tạo không gian riêng và tài khoản chủ, dùng được ngay. */
export async function register(_prev: unknown, fd: FormData) {
  try {
    if (!signupOpen(await getBillingSettings())) throw new AppError("FORBIDDEN", "Hiện chưa mở đăng ký. Vui lòng liên hệ quản trị viên.");
    const input = parseInput(registerSchema, Object.fromEntries(["name", "email", "password", "accept"].map((k) => [k, str(fd, k)])));
    await rateLimit(`register:ip:${await clientIp()}`, 5, 60 * 60_000);
    if (await db.user.findUnique({ where: { email: input.email } })) throw new AppError("CONFLICT", "Email này đã có tài khoản. Hãy đăng nhập.");
    const passwordHash = await hashPassword(input.password);
    const userId = await db
      .$transaction(async (tx) => {
        const workspace = await tx.workspace.create({ data: { name: input.name, kind: "CUSTOMER" } });
        const user = await tx.user.create({ data: { name: input.name, email: input.email, passwordHash, workspaceId: workspace.id, workspaceRole: "OWNER" } });
        await syncWorkspaceAccess(workspace.id, tx);
        return user.id;
      })
      .catch((e) => mapDbError(e, "Email này đã có tài khoản"));
    await createSession(userId);
    await audit(userId, "account.register", "User", userId);
  } catch (e) {
    return fail(e);
  }
  redirect("/tools");
}

async function requireOwner() {
  const user = await requireUser();
  if (!user.isCustomer || user.workspaceRole !== "OWNER") throw new AppError("FORBIDDEN", "Chỉ chủ tài khoản mới thực hiện được");
  return user;
}

const memberSchema = z.object({ name: z.string().trim().min(1, "Bắt buộc").max(120), email: emailSchema, password: newPasswordSchema });

/** Chủ không gian thêm thành viên. */
export async function addMember(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const owner = await requireOwner();
    const input = parseInput(memberSchema, { name: str(fd, "name"), email: str(fd, "email"), password: str(fd, "password") });
    const members = await db.user.count({ where: { workspaceId: owner.workspaceId, active: true } });
    if (members >= FREE_MAX_MEMBERS) throw new AppError("CONFLICT", `Mỗi đội tối đa ${FREE_MAX_MEMBERS} tài khoản`);
    await rateLimit(`member:${owner.workspaceId}`, 30, 60 * 60_000);
    if (await db.user.findUnique({ where: { email: input.email } })) throw new AppError("CONFLICT", "Email này đã có tài khoản", { email: "Đã tồn tại" });
    const user = await db.user.create({
      data: { name: input.name, email: input.email, passwordHash: await hashPassword(input.password), workspaceId: owner.workspaceId, mustChangePassword: true },
    });
    await syncWorkspaceAccess(owner.workspaceId);
    await audit(owner.id, "team.add", "User", user.id, { email: user.email });
    refresh();
  });
}

/** Khóa / mở khóa một thành viên của chính không gian mình (không áp dụng cho chủ). */
export async function setMemberActive(userId: string, active: boolean): Promise<ActionResult<void>> {
  return run(async () => {
    const owner = await requireOwner();
    const target = await db.user.findFirst({ where: { id: userId, workspaceId: owner.workspaceId, workspaceRole: "MEMBER" } });
    if (!target) throw new AppError("NOT_FOUND", "Không tìm thấy thành viên");
    if (active && (await db.user.count({ where: { workspaceId: owner.workspaceId, active: true } })) >= FREE_MAX_MEMBERS) {
      throw new AppError("CONFLICT", `Mỗi đội tối đa ${FREE_MAX_MEMBERS} tài khoản`);
    }
    await db.user.update({ where: { id: userId }, data: { active } });
    if (!active) await db.session.deleteMany({ where: { userId } });
    await audit(owner.id, "team.set_active", "User", userId, { active });
    refresh();
  });
}

/** Chủ không gian đặt mật khẩu tạm mới cho thành viên (chưa có gửi email). */
export async function resetMemberPassword(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const owner = await requireOwner();
    const password = parseInput(newPasswordSchema, str(fd, "password"));
    const target = await db.user.findFirst({ where: { id: str(fd, "userId"), workspaceId: owner.workspaceId, workspaceRole: "MEMBER" } });
    if (!target) throw new AppError("NOT_FOUND", "Không tìm thấy thành viên");
    await db.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
    await db.session.deleteMany({ where: { userId: target.id } });
    await audit(owner.id, "team.reset_password", "User", target.id);
    refresh();
  });
}

/* ================= Super Admin ================= */

const settingsSchema = z.object({
  BANK_ID: z.string().trim().max(20).regex(/^[A-Za-z0-9]*$/, "Chỉ gồm chữ và số, ví dụ VCB, MB, 970436"),
  BANK_ACCOUNT: z.string().trim().max(30).regex(/^[A-Za-z0-9]*$/, "Chỉ gồm chữ và số"),
  BANK_ACCOUNT_NAME: z.string().trim().max(100),
  CONTACT: z.string().trim().max(300),
  AI_PER_DAY: z.string().trim().regex(/^\d{1,4}$/, "Nhập số từ 0 đến 9999"),
});

export async function saveBillingSettings(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(settingsSchema, Object.fromEntries(Object.keys(settingsSchema.shape).map((k) => [k, str(fd, k) || (k === "AI_PER_DAY" ? "0" : "")])));
    const signup = fd.get("SIGNUP_ENABLED") === "on";
    const values = { ...input, SIGNUP_ENABLED: signup ? "true" : "" };
    for (const [key, value] of Object.entries(values)) {
      if (!value) await db.toolSetting.deleteMany({ where: { tool: "billing", key } });
      else await db.toolSetting.upsert({ where: { tool_key: { tool: "billing", key } }, create: { tool: "billing", key, value }, update: { value } });
    }
    await audit(me.id, "billing.settings", "ToolSetting", "billing", { signup });
    refresh();
  });
}
