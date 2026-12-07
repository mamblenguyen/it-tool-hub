"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { requireSuperAdmin } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { TOOLS, getTool, getToolSettings, isValidToolRole, type ToolKey } from "@/core/tools/registry";
import { setToolSetting } from "@/core/tool-settings";
import { parseSetting } from "@/core/tools/settings-spec";
import { parseInput, userCreateSchema, userUpdateSchema } from "@/core/validation";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";
import { run, str } from "./_util";

const refresh = () => revalidatePath("/admin", "layout");

/** At least one active Super Admin must remain, otherwise nobody could manage accounts any more. */
async function assertAnotherSuperAdmin(excludingUserId: string) {
  const others = await db.user.count({ where: { systemRole: "SUPER_ADMIN", active: true, id: { not: excludingUserId } } });
  if (others === 0) throw new AppError("CONFLICT", "Phải còn ít nhất một Super Admin đang hoạt động");
}

/** Readable one-time password: 14 chars from an alphabet without look-alikes (0/O, 1/l). */
function temporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(14), (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * Creates an account. Tool roles come from fields named `tool:<key>` (empty = no access).
 * The account must change its password at first sign-in.
 */
export async function createUser(fd: FormData): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(userCreateSchema, {
      name: str(fd, "name"),
      email: str(fd, "email"),
      password: str(fd, "password"),
      systemRole: str(fd, "systemRole") || "USER",
    });
    if (await db.user.findUnique({ where: { email: input.email } })) {
      throw new AppError("CONFLICT", "Email này đã có tài khoản", { email: "Email đã tồn tại" });
    }
    const grants = TOOLS.map((t) => ({ tool: t.key, role: str(fd, `tool:${t.key}`) })).filter((g) => g.role);
    for (const g of grants) if (!isValidToolRole(g.tool, g.role)) throw new AppError("VALIDATION", `Vai trò không hợp lệ cho tool ${g.tool}`);

    const user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        systemRole: input.systemRole,
        mustChangePassword: true,
        toolAccess: { create: grants.map((g) => ({ ...g, grantedById: me.id })) },
      },
    });
    await audit(me.id, "user.create", "User", user.id, { email: user.email, systemRole: user.systemRole, tools: grants });
    refresh();
    return { id: user.id };
  });
}

export async function updateUser(userId: string, patch: { name?: string; systemRole?: "SUPER_ADMIN" | "USER"; active?: boolean }): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(userUpdateSchema, patch);
    const target = await db.user.findUnique({ where: { id: userId } });
    if (!target) throw new AppError("NOT_FOUND", "Không tìm thấy tài khoản");
    if (target.workspaceId !== INTERNAL_WORKSPACE_ID && input.systemRole === "SUPER_ADMIN") {
      throw new AppError("CONFLICT", "Tài khoản của khách hàng không thể làm Super Admin");
    }
    if (userId === me.id &&(input.active === false || input.systemRole === "USER")) {
      throw new AppError("CONFLICT", "Không thể tự khóa hoặc tự hạ quyền tài khoản của chính mình");
    }
    const losesSuperAdmin = target.systemRole === "SUPER_ADMIN" && (input.systemRole === "USER" || input.active === false);
    if (losesSuperAdmin) await assertAnotherSuperAdmin(userId);

    await db.user.update({ where: { id: userId }, data: input });
    // A locked account is signed out everywhere immediately.
    if (input.active === false) await db.session.deleteMany({ where: { userId } });
    await audit(me.id, "user.update", "User", userId, input);
    refresh();
  });
}

/** Grants (role) or removes (role = null) access to one tool. */
export async function setToolAccess(userId: string, tool: string, role: string | null): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    if (!getTool(tool)) throw new AppError("VALIDATION", "Tool không tồn tại");
    if (role !== null && !isValidToolRole(tool, role)) throw new AppError("VALIDATION", "Vai trò không hợp lệ");
    if (await db.user.count({ where: { id: userId, workspaceId: { not: INTERNAL_WORKSPACE_ID } } })) {
      throw new AppError("CONFLICT", "Quyền của tài khoản khách hàng do gói quyết định");
    }
    if (role === null) {
      await db.toolAccess.deleteMany({ where: { userId, tool } });
    } else {
      await db.toolAccess.upsert({
        where: { userId_tool: { userId, tool } },
        create: { userId, tool, role, grantedById: me.id },
        update: { role, grantedById: me.id },
      });
    }
    await audit(me.id, role ? "access.grant" : "access.revoke", "User", userId, { tool, role });
    refresh();
  });
}

/** Sets a new temporary password (shown once to the admin), signs the user out everywhere. */
export async function resetPassword(userId: string): Promise<ActionResult<{ password: string }>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    if (userId === me.id) throw new AppError("CONFLICT", "Đổi mật khẩu của chính bạn ở trang Tài khoản của tôi");
    const password = temporaryPassword();
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } }),
      db.session.deleteMany({ where: { userId } }),
    ]);
    await audit(me.id, "user.reset_password", "User", userId);
    refresh();
    return { password };
  });
}

export async function revokeSessions(userId: string): Promise<ActionResult<number>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const r = await db.session.deleteMany({ where: { userId } });
    await audit(me.id, "session.revoke_all", "User", userId, { count: r.count });
    refresh();
    return r.count;
  });
}

export async function saveToolSettings(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const tool = str(fd, "tool");
    if (!tool) throw new AppError("VALIDATION", "Thiếu tool");
    const toolDef = getTool(tool);
    if (!toolDef) throw new AppError("VALIDATION", "Tool không tồn tại");

    const fields = getToolSettings(tool);
    const toolKey = tool as ToolKey;
    // Validate everything first, so one wrong field never leaves the tool half-saved.
    const values = fields.map((field) => {
      const raw = fd.get(`setting:${field.key}`);
      const value = typeof raw === "string" ? raw.trim() : "";
      if (field.secret) {
        // bí mật: để trống = giữ nguyên giá trị đã lưu; tick "Xoá" mới xoá
        if (fd.get(`clear:${field.key}`) === "on") return { field, value: "" };
        return { field, value: value ? value : null };
      }
      if (!value || value === field.default) return { field, value: "" }; // empty / default = use the default
      const parsed = parseSetting(field, value);
      if ("error" in parsed) throw new AppError("VALIDATION", parsed.error);
      return { field, value: String(parsed.value) };
    });
    for (const { field, value } of values) if (value !== null) await setToolSetting(toolKey, field.key, value, !!field.secret);

    await audit(me.id, "tool.settings.save", "ToolSetting", tool, { tool, keys: fields.map((field) => field.key) });
    refresh();
  });
}
