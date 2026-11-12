"use server";

import { z } from "zod";
import { db } from "@/core/db";
import { requireSpacePermission } from "@/modules/docs/auth/access";
import { requireUser } from "@/modules/docs/auth/session";
import { AppError } from "@/core/errors";
import { renderMarkdown, type RenderedMarkdown } from "@/modules/docs/lib/markdown";
import { rateLimit } from "@/core/rate-limit";
import { documentInput, parseInput } from "@/modules/docs/lib/validation";
import { createDocument, deleteDocument, restoreVersion, updateDocument } from "@/modules/docs/services/documents";
import { addComment, applyTransition, REVIEW_ACTIONS } from "@/modules/docs/services/review";
import { spaceIdOf } from "@/modules/docs/services/space-lookup";
import { revalidatePublic, run } from "@/modules/docs/actions/_util";

export async function saveDocument(id: string | null, input: unknown) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const parsed = parseInput(documentInput, input);
    // For updates the project comes from the stored document, never from the client.
    const spaceId = id ? await spaceIdOf.document(id) : parsed.spaceId;
    const { user } = await requireSpacePermission(spaceId, "content:write");
    const data = { ...parsed, spaceId };
    const space = await db.space.findUnique({ where: { id: spaceId }, select: { id: true } });
    if (!space) throw new AppError("VALIDATION", "Dự án không tồn tại", { spaceId: "Dự án không tồn tại" });
    if (data.categoryId) {
      const cat = await db.category.findFirst({ where: { id: data.categoryId, spaceId }, select: { id: true } });
      if (!cat) throw new AppError("VALIDATION", "Danh mục không thuộc dự án này", { categoryId: "Danh mục không hợp lệ" });
    }
    const doc = id ? await updateDocument(id, data, user.id) : await createDocument(data, user.id);
    revalidatePublic();
    return { id: doc.id, version: doc.currentVersion, status: doc.status };
  });
}

/** Runs one step of the review workflow (submit, approve, request changes, publish, ...). */
export async function transitionDocument(id: string, action: unknown, comment?: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const act = parseInput(z.enum(REVIEW_ACTIONS), action);
    const text = parseInput(z.string().max(2000).optional(), comment);
    // Role is resolved per project; the transition table then checks the exact permission for this step.
    const { user, role } = await requireSpacePermission(await spaceIdOf.document(id), "content:read");
    await rateLimit(`review:${user.id}`, 60, 60_000);
    const res = await applyTransition({ documentId: id, action: act, userId: user.id, role, comment: text });
    revalidatePublic();
    return res;
  });
}

export async function commentOnDocument(id: string, body: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const text = parseInput(z.string().trim().min(1, "Bắt buộc").max(2000), body);
    const { user } = await requireSpacePermission(await spaceIdOf.document(id), "content:read");
    await rateLimit(`comment:${user.id}`, 30, 60_000);
    await addComment(id, user.id, text);
    revalidatePublic();
  });
}

export async function removeDocument(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.document(id), "content:delete");
    await deleteDocument(id, user.id);
    revalidatePublic();
  });
}

export async function restoreDocumentVersion(id: string, version: number) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.document(id), "content:write");
    await restoreVersion(id, Number(version), user.id);
    revalidatePublic();
  });
}

/** Server-side preview with the exact same sanitising pipeline as the public site. */
export async function previewMarkdown(content: string): Promise<RenderedMarkdown | null> {
  const user = await requireUser().catch(() => null);
  if (!user) return null;
  await rateLimit(`preview:${user.id}`, 120, 60_000);
  return renderMarkdown(String(content).slice(0, 500_000));
}
