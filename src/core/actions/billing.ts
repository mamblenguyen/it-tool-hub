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
import { approveOrder, createOrder, getBillingSettings, signupOpen, syncAllCustomers, syncWorkspaceAccess } from "@/core/billing";
import { isToolKey } from "@/core/billing-model";
import { run, str } from "./_util";

const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/billing");
  revalidatePath("/team");
  revalidatePath("/pricing");
};

const periodSchema = z.enum(["MONTH", "YEAR", "LIFETIME"]);

/* ================= Khách hàng ================= */

const registerSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc").max(120),
  company: z.string().trim().max(120),
  phone: z.string().trim().regex(/^[0-9+ .-]{8,20}$/, "Số điện thoại không hợp lệ"),
  email: emailSchema,
  password: newPasswordSchema,
  planId: z.string().min(1, "Chọn gói").max(64),
  period: periodSchema,
  accept: z.literal("on", { message: "Bạn cần đồng ý với điều khoản" }),
});

/**
 * Khách tự đăng ký: tạo không gian riêng và tài khoản chủ.
 * - Gói miễn phí: dùng ngay.
 * - Gói trả phí khi đang mở dùng thử: dùng ngay trong số ngày thử (mỗi số điện thoại một lần), trả tiền sau.
 * - Còn lại: tạo đơn chuyển khoản, chờ duyệt.
 */
export async function register(_prev: unknown, fd: FormData) {
  let target = "/billing";
  try {
    const settings = await getBillingSettings();
    if (!signupOpen(settings)) throw new AppError("FORBIDDEN", "Hiện chưa mở đăng ký. Vui lòng liên hệ quản trị viên.");
    const input = parseInput(registerSchema, Object.fromEntries(["name", "company", "phone", "email", "password", "planId", "period", "accept"].map((k) => [k, str(fd, k)])));
    await rateLimit(`register:ip:${await clientIp()}`, 5, 60 * 60_000);
    if (await db.user.findUnique({ where: { email: input.email } })) {
      throw new AppError("CONFLICT", "Email này đã có tài khoản. Hãy đăng nhập để mua gói.");
    }
    const passwordHash = await hashPassword(input.password);
    const phone = input.phone.replace(/\D/g, "");
    const trialDays = Number(settings.TRIAL_DAYS) || 0;
    const userId = await db
      .$transaction(async (tx) => {
        const plan = await tx.plan.findFirst({ where: { id: input.planId, active: true } });
        if (!plan) throw new AppError("VALIDATION", "Gói không tồn tại hoặc đã ngừng bán", { planId: "Không hợp lệ" });
        const triedBefore = await tx.workspace.count({ where: { phone } });
        const workspace = await tx.workspace.create({ data: { name: input.company || input.name, phone, kind: "CUSTOMER" } });
        const user = await tx.user.create({
          data: { name: input.name, email: input.email, passwordHash, workspaceId: workspace.id, workspaceRole: "OWNER" },
        });
        if (plan.isFree) {
          target = "/";
        } else if (trialDays > 0 && !triedBefore) {
          const now = new Date();
          await tx.subscription.create({ data: { workspaceId: workspace.id, planId: plan.id, startsAt: now, endsAt: new Date(now.getTime() + trialDays * 86_400_000), trial: true } });
          target = "/";
        } else {
          await createOrder(workspace.id, plan.id, input.period, tx);
        }
        await syncWorkspaceAccess(workspace.id, tx);
        return user.id;
      })
      .catch((e) => {
        if (e instanceof AppError) throw e;
        return mapDbError(e, "Email này đã có tài khoản");
      });
    await createSession(userId);
    await audit(userId, "billing.register", "User", userId, { planId: input.planId, period: input.period });
  } catch (e) {
    return fail(e);
  }
  redirect(target);
}

async function requireOwner() {
  const user = await requireUser();
  if (!user.isCustomer || user.workspaceRole !== "OWNER") throw new AppError("FORBIDDEN", "Chỉ chủ tài khoản mới thực hiện được");
  return user;
}

/** Mua / gia hạn / đổi gói. */
export async function placeOrder(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireOwner();
    await rateLimit(`order:${user.workspaceId}`, 20, 60 * 60_000);
    const planId = parseInput(z.string().min(1, "Chọn gói").max(64), str(fd, "planId"));
    const period = parseInput(periodSchema, str(fd, "period"));
    const order = await createOrder(user.workspaceId, planId, period);
    await audit(user.id, "billing.order", "Order", order.id, { code: order.code, amount: order.amount });
    refresh();
  });
}

/** Khách bấm "Tôi đã chuyển khoản" hoặc hủy đơn của chính mình. */
export async function updateOwnOrder(orderId: string, action: "claim" | "cancel"): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireOwner();
    const r = await db.order.updateMany({
      where: { id: orderId, workspaceId: user.workspaceId, status: action === "claim" ? "PENDING" : { in: ["PENDING", "CLAIMED"] } },
      data: { status: action === "claim" ? "CLAIMED" : "CANCELLED" },
    });
    if (!r.count) throw new AppError("CONFLICT", "Đơn này không còn ở trạng thái đó");
    await audit(user.id, `billing.${action}`, "Order", orderId);
    refresh();
  });
}

const memberSchema = z.object({ name: z.string().trim().min(1, "Bắt buộc").max(120), email: emailSchema, password: newPasswordSchema });

/** Chủ không gian thêm thành viên, trong giới hạn của gói đang dùng. */
export async function addMember(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const owner = await requireOwner();
    const input = parseInput(memberSchema, { name: str(fd, "name"), email: str(fd, "email"), password: str(fd, "password") });
    const subscription = await db.subscription.findUnique({ where: { workspaceId: owner.workspaceId }, include: { plan: true } });
    if (!subscription || subscription.endsAt <= new Date()) throw new AppError("FORBIDDEN", "Cần có gói còn hạn để thêm thành viên");
    const members = await db.user.count({ where: { workspaceId: owner.workspaceId, active: true } });
    if (members >= subscription.plan.maxMembers) throw new AppError("CONFLICT", `Gói ${subscription.plan.name} cho tối đa ${subscription.plan.maxMembers} tài khoản`);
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
    if (active) {
      const subscription = await db.subscription.findUnique({ where: { workspaceId: owner.workspaceId }, include: { plan: true } });
      const members = await db.user.count({ where: { workspaceId: owner.workspaceId, active: true } });
      if (!subscription || members >= subscription.plan.maxMembers) throw new AppError("CONFLICT", "Đã đủ số tài khoản của gói");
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

const money = z.coerce.number().int("Nhập số nguyên").min(0).max(1_000_000_000);
const planSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc").max(80),
  description: z.string().trim().max(1000),
  priceMonthly: money,
  priceYearly: money,
  priceLifetime: money,
  maxMembers: z.coerce.number().int().min(1, "Ít nhất 1").max(1000),
  aiPerDay: z.coerce.number().int().min(0).max(10_000),
  position: z.coerce.number().int().min(0).max(1000),
});

/**
 * Lưu gói. Hệ thống chỉ có HAI gói: một gói miễn phí (chọn vài tool cơ bản) và một gói trả phí "Trọn bộ" (mọi tool).
 * Giá của gói trả phí có thể để 0 hết: gói chưa mở bán, bảng giá hiện "giá sẽ được cập nhật".
 */
export async function savePlan(id: string | null, fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(planSchema, Object.fromEntries(Object.keys(planSchema.shape).map((k) => [k, str(fd, k)])));
    const isFree = fd.get("isFree") === "on";
    const allTools = !isFree;
    const tools = isFree ? fd.getAll("tools").filter((t): t is string => typeof t === "string" && isToolKey(t)) : [];
    if (isFree && !tools.length) throw new AppError("VALIDATION", "Chọn ít nhất một tool cho gói miễn phí", { tools: "Bắt buộc" });
    if (!id && !isFree && (await db.plan.count({ where: { isFree: false, active: true } }))) {
      throw new AppError("CONFLICT", "Đã có gói trả phí. Hệ thống chỉ bán một gói trả phí: hãy sửa gói hiện có.");
    }
    const data = { ...input, ...(isFree ? { priceMonthly: 0, priceYearly: 0, priceLifetime: 0 } : {}), tools, allTools, isFree, active: fd.get("active") === "on" };
    const wasFree = id ? !!(await db.plan.findFirst({ where: { id, isFree: true } })) : false;
    const plan = id ? await db.plan.update({ where: { id }, data }) : await db.plan.create({ data });
    if (isFree) await db.plan.updateMany({ where: { id: { not: plan.id }, isFree: true }, data: { isFree: false, active: false } });
    // chỉ một gói trả phí đang bán
    if (!isFree && plan.active) await db.plan.updateMany({ where: { id: { not: plan.id }, isFree: false }, data: { active: false } });
    // Khách đang dùng gói này nhận ngay danh sách tool mới
    if (isFree || wasFree) {
      await syncAllCustomers();
    } else {
      const subscribers = await db.subscription.findMany({ where: { planId: plan.id }, select: { workspaceId: true } });
      for (const s of subscribers) await syncWorkspaceAccess(s.workspaceId);
    }
    await audit(me.id, "billing.plan_save", "Plan", plan.id, { name: plan.name, free: isFree });
    refresh();
  });
}

export async function deletePlan(id: string): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const used = (await db.order.count({ where: { planId: id } })) + (await db.subscription.count({ where: { planId: id } }));
    if (used) throw new AppError("CONFLICT", "Gói đã có đơn hàng hoặc khách đang dùng. Hãy bỏ chọn “Đang bán” thay vì xóa.");
    await db.plan.delete({ where: { id } });
    await audit(me.id, "billing.plan_delete", "Plan", id);
    refresh();
  });
}

export async function approveOrderAction(orderId: string): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const { order, endsAt } = await approveOrder(orderId, me.id);
    await audit(me.id, "billing.approve", "Order", orderId, { code: order.code, amount: order.amount, endsAt: endsAt.toISOString() });
    refresh();
  });
}

export async function rejectOrderAction(orderId: string): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const r = await db.order.updateMany({ where: { id: orderId, status: { in: ["PENDING", "CLAIMED"] } }, data: { status: "REJECTED", decidedById: me.id, decidedAt: new Date() } });
    if (!r.count) throw new AppError("CONFLICT", "Đơn này đã được xử lý");
    await audit(me.id, "billing.reject", "Order", orderId);
    refresh();
  });
}

/** Admin đặt ngày hết hạn của một khách (tặng thêm ngày, hoặc khóa ngay bằng một ngày đã qua). */
export async function setSubscriptionEnd(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const workspaceId = str(fd, "workspaceId");
    const day = parseInput(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Chọn ngày"), str(fd, "endsAt"));
    const endsAt = new Date(`${day}T23:59:59+07:00`);
    const r = await db.subscription.updateMany({ where: { workspaceId }, data: { endsAt } });
    if (!r.count) throw new AppError("NOT_FOUND", "Khách này chưa có thuê bao. Hãy duyệt một đơn hàng trước.");
    await audit(me.id, "billing.set_end", "Workspace", workspaceId, { endsAt: day });
    refresh();
  });
}

const settingsSchema = z.object({
  BANK_ID: z.string().trim().max(20).regex(/^[A-Za-z0-9]*$/, "Chỉ gồm chữ và số, ví dụ VCB, MB, 970436"),
  BANK_ACCOUNT: z.string().trim().max(30).regex(/^[A-Za-z0-9]*$/, "Chỉ gồm chữ và số"),
  BANK_ACCOUNT_NAME: z.string().trim().max(100),
  CONTACT: z.string().trim().max(300),
  TRIAL_DAYS: z.string().trim().regex(/^([0-9]|[1-8][0-9]|90)$/, "Nhập số ngày từ 0 đến 90"),
});

export async function saveBillingSettings(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(settingsSchema, Object.fromEntries(Object.keys(settingsSchema.shape).map((k) => [k, str(fd, k) || (k === "TRIAL_DAYS" ? "0" : "")])));
    const signup = fd.get("SIGNUP_ENABLED") === "on";
    if (signup && (!input.BANK_ID || !input.BANK_ACCOUNT)) throw new AppError("VALIDATION", "Nhập ngân hàng và số tài khoản trước khi mở đăng ký");
    const values = { ...input, SIGNUP_ENABLED: signup ? "true" : "" };
    for (const [key, value] of Object.entries(values)) {
      if (!value) await db.toolSetting.deleteMany({ where: { tool: "billing", key } });
      else await db.toolSetting.upsert({ where: { tool_key: { tool: "billing", key } }, create: { tool: "billing", key, value }, update: { value } });
    }
    await audit(me.id, "billing.settings", "ToolSetting", "billing", { signup });
    refresh();
  });
}
