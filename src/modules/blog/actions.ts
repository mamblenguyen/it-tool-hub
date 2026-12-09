"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/core/db";
import { requireSuperAdmin } from "@/core/auth/session";
import { createApiKey, setAutomationValue } from "@/core/automation";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { slugify } from "@/core/slug";
import { parseInput } from "@/core/validation";
import { run, str } from "@/core/actions/_util";
import { seoIssues } from "./seo";

const postSchema = z.object({
  title: z.string().trim().min(5, "Quá ngắn").max(200),
  description: z.string().trim().max(400),
  keyword: z.string().trim().max(80),
  content: z.string().trim().min(1, "Nhập nội dung").max(60_000),
});

export async function savePost(id: string | null, fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(postSchema, Object.fromEntries(Object.keys(postSchema.shape).map((k) => [k, str(fd, k)])));
    const publish = fd.get("publish") === "on";
    const current = id ? await db.post.findUnique({ where: { id } }) : null;
    if (id && !current) throw new AppError("NOT_FOUND", "Không tìm thấy bài viết");
    let slug = current?.slug ?? "";
    if (!slug) {
      const base = slugify(input.title).slice(0, 80) || "bai-viet";
      slug = base;
      for (let i = 2; await db.post.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
    }
    const data = { ...input, warnings: seoIssues(input), status: publish ? ("PUBLISHED" as const) : ("DRAFT" as const), publishedAt: publish ? (current?.publishedAt ?? new Date()) : null };
    const post = current ? await db.post.update({ where: { id: current.id }, data }) : await db.post.create({ data: { ...data, slug } });
    await audit(me.id, "tool.post_save", "Post", post.id, { status: post.status });
    revalidatePath("/admin/posts");
    revalidatePath("/tin-tuc", "layout");
  });
}

export async function deletePost(id: string): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    await db.post.deleteMany({ where: { id } });
    await audit(me.id, "tool.post_delete", "Post", id);
    revalidatePath("/admin/posts");
    revalidatePath("/tin-tuc", "layout");
  });
}

/** Khóa chỉ hiện đúng một lần ở đây; hệ thống chỉ lưu bản băm. */
export async function newAutomationKey(): Promise<ActionResult<string>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const key = await createApiKey();
    await audit(me.id, "tool.automation_key", "ToolSetting", "automation");
    return key;
  });
}

export async function saveGeminiImage(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    await requireSuperAdmin();
    await setAutomationValue("GEMINI_IMAGE_MODEL", parseInput(z.string().trim().regex(/^[a-z0-9.-]{3,60}$/, "Tên mô hình ảnh không hợp lệ"), str(fd, "imageModel")));
    const key = str(fd, "imageKey").trim();
    // để trống = giữ khóa cũ
    if (key) await setAutomationValue("GEMINI_IMAGE_KEY", parseInput(z.string().min(20).max(200).regex(/^\S+$/, "Khóa không được có khoảng trắng"), key), true);
    revalidatePath("/admin/automation");
  });
}

export async function saveGeminiModel(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    await requireSuperAdmin();
    await setAutomationValue("GEMINI_MODEL", parseInput(z.string().trim().regex(/^[a-z0-9.-]{3,60}$/, "Tên mô hình không hợp lệ"), str(fd, "model")));
    revalidatePath("/admin/automation");
  });
}
