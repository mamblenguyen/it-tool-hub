import "server-only";
import { db } from "@/core/db";
import { mapDbError } from "@/core/db-errors";
import { AppError } from "@/core/errors";
import { audit } from "@/core/audit";
import type { DocStatus, Prisma } from "@/generated/prisma/client";
import type { DocumentInput } from "@/modules/docs/lib/validation";

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export async function listDocuments(opts: {
  /** Restrict to these projects; omit for every project (global administrators only). */
  spaceIds?: string[];
  status?: DocStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<Page<Awaited<ReturnType<typeof findDocs>>[number]>> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));
  const q = opts.q?.trim().slice(0, 100);
  // Không phân biệt dấu ("dang nhap" khớp "Đăng nhập"), qua hub_fold() (migration 20261113000000_unaccent_search).
  const matching = q
    ? await db.$queryRaw<{ id: string }[]>`
        SELECT d.id FROM "Document" d
        WHERE hub_fold(d.title) LIKE hub_fold(${`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`})
           OR hub_fold(d.slug) LIKE hub_fold(${`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`})`
    : null;
  const where: Prisma.DocumentWhereInput = {
    ...(opts.spaceIds ? { spaceId: { in: opts.spaceIds } } : {}),
    ...(opts.status ? { status: opts.status } : {}),
    ...(matching ? { id: { in: matching.map((r) => r.id) } } : {}),
  };
  const [items, total] = await Promise.all([findDocs(where, (page - 1) * pageSize, pageSize), db.document.count({ where })]);
  return { items, total, page, pageSize };
}

function findDocs(where: Prisma.DocumentWhereInput, skip: number, take: number) {
  return db.document.findMany({
    where,
    skip,
    take,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, title: true, slug: true, status: true, updatedAt: true, currentVersion: true,
      space: { select: { slug: true, title: true } },
      category: { select: { title: true } },
      author: { select: { name: true } },
    },
  });
}

export async function getDocument(id: string) {
  const doc = await db.document.findUnique({ where: { id }, include: { space: true, category: true } });
  if (!doc) throw new AppError("NOT_FOUND", "Không tìm thấy tài liệu");
  return doc;
}

export async function createDocument(input: DocumentInput, userId: string) {
  try {
    return await db.$transaction(async (tx) => {
      const { note, ...data } = input;
      const doc = await tx.document.create({
        data: { ...data, authorId: userId, currentVersion: 1 },
      });
      await tx.documentVersion.create({
        data: { documentId: doc.id, version: 1, title: doc.title, summary: doc.summary, content: doc.content, note: note ?? "Tạo mới", createdById: userId },
      });
      await audit(userId, "document.create", "Document", doc.id, { slug: doc.slug }, tx);
      return doc;
    });
  } catch (e) {
    mapDbError(e);
  }
}

export async function updateDocument(id: string, input: DocumentInput, userId: string) {
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.document.findUnique({ where: { id } });
      if (!existing) throw new AppError("NOT_FOUND", "Không tìm thấy tài liệu");
      const { note, spaceId: _space, ...data } = input;
      void _space;
      const contentChanged =
        existing.title !== data.title || existing.content !== data.content || (existing.summary ?? null) !== (data.summary ?? null);
      const nextVersion = contentChanged ? existing.currentVersion + 1 : existing.currentVersion;
      // Approval and publication apply to one specific version, so changing the content invalidates them.
      const invalidated = contentChanged && ["IN_REVIEW", "APPROVED", "PUBLISHED"].includes(existing.status);
      const doc = await tx.document.update({ where: { id }, data: { ...data, currentVersion: nextVersion, ...(invalidated ? { status: "DRAFT" as const } : {}) } });
      if (invalidated) {
        await tx.reviewEvent.create({
          data: { documentId: id, userId, kind: "STATUS_CHANGE", body: `Nội dung đã thay đổi nên tài liệu quay về Nháp và cần duyệt lại (v${nextVersion})`, version: nextVersion },
        });
      }
      if (contentChanged) {
        await tx.documentVersion.create({
          data: { documentId: id, version: nextVersion, title: doc.title, summary: doc.summary, content: doc.content, note, createdById: userId },
        });
      }
      await audit(userId, "document.update", "Document", id, { version: nextVersion }, tx);
      return doc;
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    mapDbError(e);
  }
}

export async function deleteDocument(id: string, userId: string) {
  try {
    const doc = await db.document.delete({ where: { id } });
    await audit(userId, "document.delete", "Document", id, { slug: doc.slug });
  } catch (e) {
    mapDbError(e);
  }
}

export async function listVersions(documentId: string) {
  return db.documentVersion.findMany({
    where: { documentId },
    orderBy: { version: "desc" },
    select: { id: true, version: true, title: true, note: true, createdAt: true, createdBy: { select: { name: true } } },
  });
}

export async function restoreVersion(documentId: string, version: number, userId: string) {
  return db.$transaction(async (tx) => {
    const [doc, snap] = await Promise.all([
      tx.document.findUnique({ where: { id: documentId } }),
      tx.documentVersion.findUnique({ where: { documentId_version: { documentId, version } } }),
    ]);
    if (!doc || !snap) throw new AppError("NOT_FOUND", "Không tìm thấy phiên bản");
    const next = doc.currentVersion + 1;
    const invalidated = ["IN_REVIEW", "APPROVED", "PUBLISHED"].includes(doc.status);
    await tx.document.update({
      where: { id: documentId },
      data: { title: snap.title, summary: snap.summary, content: snap.content, currentVersion: next, ...(invalidated ? { status: "DRAFT" as const } : {}) },
    });
    await tx.documentVersion.create({
      data: { documentId, version: next, title: snap.title, summary: snap.summary, content: snap.content, note: `Khôi phục từ phiên bản ${version}`, createdById: userId },
    });
    await audit(userId, "document.restore", "Document", documentId, { from: version, to: next }, tx);
    return next;
  });
}

// ---------- Public reads ----------

export type NavNode =
  | { type: "category"; id: string; title: string; children: NavNode[] }
  | { type: "doc"; id: string; title: string; slug: string; status: DocStatus };

const WORKING_STATUSES: DocStatus[] = ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"];
const visibleStatuses = (includeDrafts: boolean): DocStatus[] => (includeDrafts ? ["PUBLISHED", ...WORKING_STATUSES] : ["PUBLISHED"]);

/** Sidebar tree. Archived documents never appear; unpublished ones only for project members. */
export async function getNavTree(spaceId: string, includeDrafts = false): Promise<NavNode[]> {
  const statuses = visibleStatuses(includeDrafts);
  const [categories, docs] = await Promise.all([
    db.category.findMany({ where: { spaceId }, orderBy: [{ position: "asc" }, { title: "asc" }] }),
    db.document.findMany({
      where: { spaceId, status: { in: statuses } },
      orderBy: [{ position: "asc" }, { title: "asc" }],
      select: { id: true, title: true, slug: true, categoryId: true, status: true },
    }),
  ]);

  const build = (parentId: string | null): NavNode[] => {
    const cats = categories
      .filter((c) => c.parentId === parentId)
      .map((c): NavNode => ({ type: "category", id: c.id, title: c.title, children: build(c.id) }))
      .filter((n) => n.type === "category" && n.children.length > 0);
    const leaf = docs
      .filter((d) => (parentId === null ? d.categoryId === null : d.categoryId === parentId))
      .map((d): NavNode => ({ type: "doc", id: d.id, title: d.title, slug: d.slug, status: d.status }));
    return [...leaf, ...cats];
  };
  // Root-level documents first, then categories.
  return build(null);
}

export function flattenDocs(nodes: NavNode[]): Extract<NavNode, { type: "doc" }>[] {
  return nodes.flatMap((n) => (n.type === "doc" ? [n] : flattenDocs(n.children)));
}

export async function getPublishedDocument(spaceId: string, slug: string, includeDrafts = false) {
  const doc = await db.document.findUnique({
    where: { spaceId_slug: { spaceId, slug } },
    include: { category: { include: { parent: true } } },
  });
  if (!doc) return null;
  return visibleStatuses(includeDrafts).includes(doc.status) ? doc : null;
}
