import "server-only";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { audit } from "@/core/audit";
import { assertCan, type Permission, type Role } from "@/modules/docs/auth/permissions";
import type { DocStatus, ReviewEventKind } from "@/generated/prisma/client";

export const REVIEW_ACTIONS = ["submit", "withdraw", "approve", "request_changes", "publish", "unpublish", "archive", "unarchive"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

type Rule = { from: readonly DocStatus[]; to: DocStatus; permission: Permission; event: ReviewEventKind; needsComment?: boolean; label: string };

/**
 * Document life cycle:
 *   DRAFT ──submit──▶ IN_REVIEW ──approve──▶ APPROVED ──publish──▶ PUBLISHED
 *                        │  └─request_changes─▶ CHANGES_REQUESTED ─submit─▶ IN_REVIEW
 * Only an approved document can be published (administrators may bypass; the bypass is audited).
 */
export const RULES: Record<ReviewAction, Rule> = {
  submit: { from: ["DRAFT", "CHANGES_REQUESTED"], to: "IN_REVIEW", permission: "content:submit", event: "SUBMITTED", label: "Gửi duyệt" },
  withdraw: { from: ["IN_REVIEW", "APPROVED"], to: "DRAFT", permission: "content:write", event: "STATUS_CHANGE", label: "Rút lại về nháp" },
  approve: { from: ["IN_REVIEW"], to: "APPROVED", permission: "content:review", event: "APPROVED", label: "Duyệt" },
  request_changes: { from: ["IN_REVIEW"], to: "CHANGES_REQUESTED", permission: "content:review", event: "CHANGES_REQUESTED", needsComment: true, label: "Yêu cầu sửa" },
  publish: { from: ["APPROVED"], to: "PUBLISHED", permission: "content:publish", event: "PUBLISHED", label: "Xuất bản" },
  unpublish: { from: ["PUBLISHED"], to: "DRAFT", permission: "content:publish", event: "STATUS_CHANGE", label: "Gỡ xuất bản" },
  archive: { from: ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED", "PUBLISHED"], to: "ARCHIVED", permission: "content:write", event: "STATUS_CHANGE", label: "Lưu trữ" },
  unarchive: { from: ["ARCHIVED"], to: "DRAFT", permission: "content:write", event: "STATUS_CHANGE", label: "Khôi phục từ lưu trữ" },
};

const ADMIN_PUBLISH_BYPASS: readonly DocStatus[] = ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED"];

export const STATUS_LABEL: Record<DocStatus, string> = {
  DRAFT: "Nháp", IN_REVIEW: "Chờ duyệt", CHANGES_REQUESTED: "Cần sửa", APPROVED: "Đã duyệt", PUBLISHED: "Đã xuất bản", ARCHIVED: "Lưu trữ",
};

/** Pure: decides whether `role` may run `action` on a document in `status`. */
export function resolveTransition(action: ReviewAction, status: DocStatus, role: Role): { rule: Rule; bypass: boolean } {
  const rule = RULES[action];
  if (!rule) throw new AppError("BAD_REQUEST", "Hành động không hợp lệ");
  assertCan(role, rule.permission);
  let bypass = false;
  if (!rule.from.includes(status)) {
    if (action === "publish" && role === "ADMIN" && ADMIN_PUBLISH_BYPASS.includes(status)) bypass = true;
    else throw new AppError("CONFLICT", `Không thể "${rule.label}" khi tài liệu đang ở trạng thái "${STATUS_LABEL[status]}"`);
  }
  return { rule, bypass };
}

/** Actions the UI may offer for this status + role (the server re-checks on execution). */
export function availableActions(status: DocStatus, role: Role | null): ReviewAction[] {
  if (!role) return [];
  return REVIEW_ACTIONS.filter((a) => {
    try {
      resolveTransition(a, status, role);
      return true;
    } catch {
      return false;
    }
  });
}

export async function applyTransition(opts: { documentId: string; action: ReviewAction; userId: string; role: Role; comment?: string | null }) {
  const comment = opts.comment?.trim() || null;
  return db.$transaction(async (tx) => {
    const doc = await tx.document.findUnique({ where: { id: opts.documentId } });
    if (!doc) throw new AppError("NOT_FOUND", "Không tìm thấy tài liệu");
    const { rule, bypass } = resolveTransition(opts.action, doc.status, opts.role);
    if (rule.needsComment && !comment) throw new AppError("VALIDATION", "Cần nêu lý do/yêu cầu chỉnh sửa", { comment: "Bắt buộc" });

    // The write is conditional on the status we validated, so two concurrent decisions cannot both win.
    const res = await tx.document.updateMany({
      where: { id: doc.id, status: doc.status },
      data: { status: rule.to, publishedAt: rule.to === "PUBLISHED" ? (doc.publishedAt ?? new Date()) : doc.publishedAt },
    });
    if (res.count !== 1) throw new AppError("CONFLICT", "Tài liệu vừa được người khác thay đổi, vui lòng tải lại");

    await tx.reviewEvent.create({
      data: { documentId: doc.id, userId: opts.userId, kind: rule.event, body: comment ?? (rule.event === "STATUS_CHANGE" ? `${rule.label}` : null), version: doc.currentVersion },
    });
    await audit(opts.userId, `document.${opts.action}`, "Document", doc.id, { from: doc.status, to: rule.to, version: doc.currentVersion, ...(bypass ? { bypass: true } : {}) }, tx);
    return { from: doc.status, to: rule.to };
  });
}

export async function addComment(documentId: string, userId: string, body: string) {
  const doc = await db.document.findUnique({ where: { id: documentId }, select: { currentVersion: true } });
  if (!doc) throw new AppError("NOT_FOUND", "Không tìm thấy tài liệu");
  return db.reviewEvent.create({ data: { documentId, userId, kind: "COMMENT", body, version: doc.currentVersion } });
}

export function listEvents(documentId: string) {
  return db.reviewEvent.findMany({
    where: { documentId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, kind: true, body: true, version: true, createdAt: true, user: { select: { name: true } } },
  });
}
