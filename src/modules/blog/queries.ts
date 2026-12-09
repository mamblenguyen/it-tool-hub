import "server-only";
import { db } from "@/core/db";

/** Chỉ bài đã đăng và đã tới giờ hiển thị mới ra công khai. */
export const visible = () => ({ status: "PUBLISHED" as const, publishedAt: { lte: new Date() } });

export const listPosts = (page: number, size = 9) =>
  Promise.all([
    db.post.findMany({ where: visible(), orderBy: { publishedAt: "desc" }, skip: (page - 1) * size, take: size, select: { id: true, slug: true, title: true, description: true, publishedAt: true } }),
    db.post.count({ where: visible() }),
  ]);

export const findPost = (slug: string) => db.post.findFirst({ where: { slug, ...visible() } });

export const viDate = (d: Date) => d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
