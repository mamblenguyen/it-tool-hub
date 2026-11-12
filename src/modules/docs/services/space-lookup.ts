import "server-only";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";

const nf = (what: string) => new AppError("NOT_FOUND", `Không tìm thấy ${what}`);

/** Resolve the owning project of an entity, so permissions are always checked against the real space (never a client-supplied id). */
export const spaceIdOf = {
  async document(id: string) {
    return (await db.document.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? Promise.reject(nf("tài liệu"));
  },
  async category(id: string) {
    return (await db.category.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? Promise.reject(nf("danh mục"));
  },
  async navItem(id: string) {
    return (await db.navItem.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? Promise.reject(nf("mục menu"));
  },
  async errorCode(id: string) {
    return (await db.errorCode.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? Promise.reject(nf("mã lỗi"));
  },
  async apiVersion(id: string) {
    return (await db.apiVersion.findUnique({ where: { id }, select: { spaceId: true } }))?.spaceId ?? Promise.reject(nf("phiên bản API"));
  },
  async apiGroup(id: string) {
    return (await db.apiGroup.findUnique({ where: { id }, select: { version: { select: { spaceId: true } } } }))?.version.spaceId ?? Promise.reject(nf("nhóm API"));
  },
  async endpoint(id: string) {
    return (await db.endpoint.findUnique({ where: { id }, select: { group: { select: { version: { select: { spaceId: true } } } } } }))?.group.version.spaceId ?? Promise.reject(nf("endpoint"));
  },
};
