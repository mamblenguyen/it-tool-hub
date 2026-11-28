"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { run } from "@/core/actions/_util";
import { parseInput } from "@/core/validation";
import { categoryInputSchema, feedInputSchema } from "./model";
import { collectNews } from "./collector";
import { requireNewsAdmin, seedDefaultsIfEmpty } from "./service";

/* Mọi thao tác đều cần vai trò ADMIN của Bản tin (kiểm lại ở server) và được ghi nhật ký. */

const done = () => revalidatePath("/news");

/** Thu thập tin ngay (mất vài giây đến nửa phút). Trả về số tin mới và các chuyên ngành không lấy được. */
export async function runNow(): Promise<ActionResult<{ saved: number; failures: string[] }>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const r = await collectNews();
    if (!r.ran) throw new AppError("VALIDATION", r.reason ?? "Không chạy được");
    await audit(user.id, "news.run", "NewsState", "main", { saved: r.saved, failures: r.failures.length });
    done();
    return { saved: r.saved, failures: r.failures };
  });
}

export async function loadDefaults(): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    if (!(await seedDefaultsIfEmpty())) throw new AppError("VALIDATION", "Đã có chuyên ngành, không nạp lại bộ mặc định để khỏi trùng lặp");
    await audit(user.id, "news.defaults.load", "NewsCategory", null);
    done();
    return undefined;
  });
}

export async function addCategory(input: unknown): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const { name } = parseInput(categoryInputSchema, input);
    const last = await db.newsCategory.findFirst({ orderBy: { position: "desc" }, select: { position: true } });
    const c = await db.newsCategory.create({ data: { name, position: (last?.position ?? -1) + 1 } });
    await audit(user.id, "news.category.add", "NewsCategory", c.id, { name });
    done();
    return undefined;
  });
}

export async function setCategoryEnabled(id: string, enabled: boolean): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const r = await db.newsCategory.updateMany({ where: { id }, data: { enabled } });
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy chuyên ngành");
    await audit(user.id, "news.category.toggle", "NewsCategory", id, { enabled });
    done();
    return undefined;
  });
}

export async function deleteCategory(id: string): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const r = await db.newsCategory.deleteMany({ where: { id } }); // xóa luôn nguồn và tin của chuyên ngành (cascade)
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy chuyên ngành");
    await audit(user.id, "news.category.delete", "NewsCategory", id);
    done();
    return undefined;
  });
}

export async function addFeed(input: unknown): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const d = parseInput(feedInputSchema, input);
    if (!(await db.newsCategory.findUnique({ where: { id: d.categoryId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Không tìm thấy chuyên ngành");
    const exists = await db.newsFeed.findUnique({ where: { categoryId_url: { categoryId: d.categoryId, url: d.url } }, select: { id: true } });
    if (exists) throw new AppError("VALIDATION", "Nguồn này đã có trong chuyên ngành", { url: "Địa chỉ RSS đã tồn tại" });
    const f = await db.newsFeed.create({ data: d });
    await audit(user.id, "news.feed.add", "NewsFeed", f.id, { publisher: d.publisher, url: d.url });
    done();
    return undefined;
  });
}

export async function setFeedEnabled(id: string, enabled: boolean): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const r = await db.newsFeed.updateMany({ where: { id }, data: { enabled } });
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy nguồn");
    await audit(user.id, "news.feed.toggle", "NewsFeed", id, { enabled });
    done();
    return undefined;
  });
}

export async function deleteFeed(id: string): Promise<ActionResult<undefined>> {
  return run(async () => {
    const user = await requireNewsAdmin();
    const r = await db.newsFeed.deleteMany({ where: { id } });
    if (!r.count) throw new AppError("NOT_FOUND", "Không tìm thấy nguồn");
    await audit(user.id, "news.feed.delete", "NewsFeed", id);
    done();
    return undefined;
  });
}
