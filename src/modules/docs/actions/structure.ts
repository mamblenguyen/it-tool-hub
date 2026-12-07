"use server";

import { z } from "zod";
import { db } from "@/core/db";
import { mapDbError } from "@/core/db-errors";
import { requirePermission, requireUser } from "@/modules/docs/auth/session";
import { requireSpacePermission } from "@/modules/docs/auth/access";
import { AppError } from "@/core/errors";
import { audit } from "@/core/audit";
import { categoryInput, errorCodeInput, navItemInput, parseInput, slugSchema, spaceInput } from "@/modules/docs/lib/validation";
import { spaceIdOf } from "@/modules/docs/services/space-lookup";
import { bool, int, revalidatePublic, run, str } from "@/modules/docs/actions/_util";

/** "space:manage" on one project. The project must belong to the administrator's own workspace. */
async function requireSpaceAdmin(spaceId: string) {
  await requirePermission("space:manage");
  return (await requireSpacePermission(spaceId, "space:manage")).user;
}

const serverSpaceId = async (id: string) => (await db.apiServer.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? "";

// ---------- Spaces (Docs administrators, inside their workspace) ----------
export async function saveSpace(id: string | null, fd: FormData) {
  return run(async () => {
    const user = id ? await requireSpaceAdmin(id) : await requirePermission("space:manage");
    const data = parseInput(spaceInput, { title: str(fd, "title"), slug: str(fd, "slug"), description: str(fd, "description"), isPublic: bool(fd, "isPublic") });
    try {
      const space = id ? await db.space.update({ where: { id }, data }) : await db.space.create({ data: { ...data, workspaceId: user.workspaceId } });
      await audit(user.id, id ? "space.update" : "space.create", "Space", space.id, { isPublic: data.isPublic });
    } catch (e) {
      mapDbError(e);
    }
    revalidatePublic();
  });
}

export async function deleteSpace(id: string) {
  return run(async () => {
    const user = await requireSpaceAdmin(id);
    try {
      await db.space.delete({ where: { id } });
    } catch (e) {
      mapDbError(e);
    }
    await audit(user.id, "space.delete", "Space", id);
    revalidatePublic();
  });
}

// ---------- Project members ----------
export async function addSpaceMember(fd: FormData) {
  return run(async () => {
    await requirePermission("space:manage");
    const data = parseInput(z.object({ spaceId: z.string().min(1), userId: z.string().min(1), role: z.enum(["EDITOR", "REVIEWER"]) }), {
      spaceId: str(fd, "spaceId"), userId: str(fd, "userId"), role: str(fd, "role"),
    });
    const actor = await requireSpaceAdmin(data.spaceId);
    const access = await db.toolAccess.findFirst({ where: { userId: data.userId, tool: "docs", user: { workspaceId: actor.workspaceId } } });
    if (!access) throw new AppError("VALIDATION", "Tài khoản này chưa được cấp quyền dùng tool Tài liệu API (Super Admin cấp ở trang Quản trị Hub)");
    try {
      await db.spaceMember.upsert({
        where: { spaceId_userId: { spaceId: data.spaceId, userId: data.userId } },
        create: data,
        update: { role: data.role },
      });
    } catch (e) {
      mapDbError(e);
    }
    await audit(actor.id, "member.set", "Space", data.spaceId, { userId: data.userId, role: data.role });
    revalidatePublic();
  });
}

export async function removeSpaceMember(spaceId: string, userId: string) {
  return run(async () => {
    const actor = await requireSpaceAdmin(spaceId);
    await db.spaceMember.deleteMany({ where: { spaceId, userId } });
    await audit(actor.id, "member.remove", "Space", spaceId, { userId });
    revalidatePublic();
  });
}

// ---------- Categories ----------
export async function saveCategory(id: string | null, fd: FormData) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    // The project of an existing category comes from the database, not from the form.
    const spaceId = id ? await spaceIdOf.category(id) : str(fd, "spaceId");
    const { user } = await requireSpacePermission(spaceId, "content:write");
    const data = parseInput(categoryInput, {
      spaceId, parentId: str(fd, "parentId"), title: str(fd, "title"), slug: str(fd, "slug"), position: int(fd, "position"),
    });
    if (data.parentId) {
      const parent = await db.category.findFirst({ where: { id: data.parentId, spaceId } });
      if (!parent || parent.id === id) throw new AppError("VALIDATION", "Danh mục cha không hợp lệ", { parentId: "Danh mục cha không hợp lệ" });
      // Reject cycles: walk up from the new parent and make sure we never reach this category.
      for (let cur: string | null = parent.parentId; id && cur; ) {
        if (cur === id) throw new AppError("VALIDATION", "Không thể đặt danh mục con làm cha", { parentId: "Gây vòng lặp" });
        cur = (await db.category.findUnique({ where: { id: cur }, select: { parentId: true } }))?.parentId ?? null;
      }
    }
    try {
      const cat = id
        ? await db.category.update({ where: { id }, data: { title: data.title, slug: data.slug, parentId: data.parentId, position: data.position } })
        : await db.category.create({ data });
      await audit(user.id, id ? "category.update" : "category.create", "Category", cat.id);
    } catch (e) {
      mapDbError(e);
    }
    revalidatePublic();
  });
}

export async function deleteCategory(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.category(id), "content:delete");
    try {
      await db.category.delete({ where: { id } });
    } catch (e) {
      mapDbError(e);
    }
    await audit(user.id, "category.delete", "Category", id);
    revalidatePublic();
  });
}

/** Persist a reorder: ids are in their new order. Every affected project is permission-checked. */
export async function reorderCategories(ids: string[]) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const list = z.array(z.string()).max(500).parse(ids);
    const rows = await db.category.findMany({ where: { id: { in: list } }, select: { id: true, spaceId: true } });
    for (const spaceId of new Set(rows.map((r) => r.spaceId))) await requireSpacePermission(spaceId, "content:write");
    const known = new Set(rows.map((r) => r.id));
    await db.$transaction(list.filter((id) => known.has(id)).map((id, position) => db.category.update({ where: { id }, data: { position } })));
    revalidatePublic();
  });
}

// ---------- Navigation menus ----------
export async function saveNavItem(id: string | null, fd: FormData) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const spaceId = id ? await spaceIdOf.navItem(id) : str(fd, "spaceId");
    const { user } = await requireSpacePermission(spaceId, "content:write");
    const data = parseInput(navItemInput, {
      spaceId, location: str(fd, "location") || "HEADER", label: str(fd, "label"), url: str(fd, "url"), position: int(fd, "position"),
    });
    const item = id ? await db.navItem.update({ where: { id }, data: { ...data, spaceId: undefined } }) : await db.navItem.create({ data });
    await audit(user.id, id ? "nav.update" : "nav.create", "NavItem", item.id);
    revalidatePublic();
  });
}

export async function deleteNavItem(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.navItem(id), "content:delete");
    await db.navItem.delete({ where: { id } }).catch((e) => mapDbError(e));
    await audit(user.id, "nav.delete", "NavItem", id);
    revalidatePublic();
  });
}

// ---------- Error catalog ----------
export async function saveErrorCode(id: string | null, fd: FormData) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const spaceId = id ? await spaceIdOf.errorCode(id) : str(fd, "spaceId");
    const { user } = await requireSpacePermission(spaceId, "api:write");
    const data = parseInput(errorCodeInput, {
      spaceId, code: str(fd, "code"), httpStatus: int(fd, "httpStatus", 400), title: str(fd, "title"),
      description: str(fd, "description"), resolution: str(fd, "resolution"),
    });
    try {
      const row = id ? await db.errorCode.update({ where: { id }, data: { ...data, spaceId: undefined } }) : await db.errorCode.create({ data });
      await audit(user.id, id ? "error.update" : "error.create", "ErrorCode", row.id);
    } catch (e) {
      mapDbError(e, "Mã lỗi đã tồn tại");
    }
    revalidatePublic();
  });
}

export async function deleteErrorCode(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.errorCode(id), "api:delete");
    await db.errorCode.delete({ where: { id } }).catch((e) => mapDbError(e));
    await audit(user.id, "error.delete", "ErrorCode", id);
    revalidatePublic();
  });
}

// ---------- API versions, groups ----------
export async function saveApiVersion(fd: FormData) {
  return run(async () => {
    const data = parseInput(
      z.object({ spaceId: z.string().min(1), label: slugSchema, title: z.string().max(120).optional(), isDefault: z.boolean(), deprecated: z.boolean() }),
      { spaceId: str(fd, "spaceId"), label: str(fd, "label"), title: str(fd, "title"), isDefault: bool(fd, "isDefault"), deprecated: bool(fd, "deprecated") },
    );
    const { user } = await requireSpacePermission(data.spaceId, "api:write");
    try {
      await db.$transaction(async (tx) => {
        if (data.isDefault) await tx.apiVersion.updateMany({ where: { spaceId: data.spaceId }, data: { isDefault: false } });
        const v = await tx.apiVersion.create({ data: { ...data, title: data.title || null } });
        await audit(user.id, "apiversion.create", "ApiVersion", v.id, undefined, tx);
      });
    } catch (e) {
      mapDbError(e, "Phiên bản đã tồn tại");
    }
    revalidatePublic();
  });
}

export async function updateApiVersionFlags(id: string, flags: { isDefault?: boolean; deprecated?: boolean }) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.apiVersion(id), "api:write");
    const v = await db.apiVersion.findUnique({ where: { id } });
    if (!v) throw new AppError("NOT_FOUND", "Không tìm thấy phiên bản");
    await db.$transaction(async (tx) => {
      if (flags.isDefault) await tx.apiVersion.updateMany({ where: { spaceId: v.spaceId }, data: { isDefault: false } });
      await tx.apiVersion.update({ where: { id }, data: { isDefault: flags.isDefault ?? v.isDefault, deprecated: flags.deprecated ?? v.deprecated } });
      await audit(user.id, "apiversion.update", "ApiVersion", id, flags, tx);
    });
    revalidatePublic();
  });
}

export async function deleteApiVersion(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.apiVersion(id), "api:delete");
    await db.apiVersion.delete({ where: { id } }).catch((e) => mapDbError(e));
    await audit(user.id, "apiversion.delete", "ApiVersion", id);
    revalidatePublic();
  });
}

export async function saveApiGroup(id: string | null, fd: FormData) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const spaceId = id ? await spaceIdOf.apiGroup(id) : await spaceIdOf.apiVersion(str(fd, "versionId"));
    const { user } = await requireSpacePermission(spaceId, "api:write");
    const data = parseInput(
      z.object({ versionId: z.string().min(1), slug: slugSchema, title: z.string().trim().min(1).max(120), description: z.string().max(1000).optional(), position: z.number().int().min(0) }),
      { versionId: str(fd, "versionId"), slug: str(fd, "slug"), title: str(fd, "title"), description: str(fd, "description"), position: int(fd, "position") },
    );
    try {
      const g = id
        ? await db.apiGroup.update({ where: { id }, data: { slug: data.slug, title: data.title, description: data.description || null, position: data.position } })
        : await db.apiGroup.create({ data: { ...data, description: data.description || null } });
      await audit(user.id, id ? "apigroup.update" : "apigroup.create", "ApiGroup", g.id);
    } catch (e) {
      mapDbError(e);
    }
    revalidatePublic();
  });
}

export async function deleteApiGroup(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.apiGroup(id), "api:delete");
    await db.apiGroup.delete({ where: { id } }).catch((e) => mapDbError(e));
    await audit(user.id, "apigroup.delete", "ApiGroup", id);
    revalidatePublic();
  });
}

// ---------- Trusted servers (Docs administrators only: they unlock the Try-it proxy) ----------
export async function saveApiServer(fd: FormData) {
  return run(async () => {
    const user = await requireSpaceAdmin(str(fd, "spaceId"));
    const data = parseInput(
      z.object({
        spaceId: z.string().min(1),
        url: z.string().url().max(300).refine((u) => /^https?:\/\//i.test(u), "Chỉ cho phép http(s)"),
        description: z.string().max(200).optional(),
        tryItEnabled: z.boolean(),
      }),
      { spaceId: str(fd, "spaceId"), url: str(fd, "url"), description: str(fd, "description"), tryItEnabled: bool(fd, "tryItEnabled") },
    );
    try {
      const s = await db.apiServer.create({ data: { ...data, url: data.url.replace(/\/$/, ""), description: data.description || null } });
      await audit(user.id, "apiserver.create", "ApiServer", s.id, { tryIt: data.tryItEnabled });
    } catch (e) {
      mapDbError(e, "Server đã tồn tại");
    }
    revalidatePublic();
  });
}

export async function toggleTryIt(id: string, enabled: boolean) {
  return run(async () => {
    await requirePermission("space:manage"); // authenticate before touching the database
    const user = await requireSpaceAdmin(await serverSpaceId(id));
    await db.apiServer.update({ where: { id }, data: { tryItEnabled: !!enabled } }).catch((e) => mapDbError(e));
    await audit(user.id, "apiserver.tryit", "ApiServer", id, { enabled });
    revalidatePublic();
  });
}

export async function deleteApiServer(id: string) {
  return run(async () => {
    await requirePermission("space:manage"); // authenticate before touching the database
    const user = await requireSpaceAdmin(await serverSpaceId(id));
    await db.apiServer.delete({ where: { id } }).catch((e) => mapDbError(e));
    await audit(user.id, "apiserver.delete", "ApiServer", id);
    revalidatePublic();
  });
}

