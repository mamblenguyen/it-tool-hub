import "server-only";

import { db } from "@/core/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ToolKey } from "@/core/tools/registry";

/**
 * Dữ liệu riêng của người dùng trong một tool (bảng UserToolData): kỷ lục, lịch sử, XP của trò chơi...
 * Chỉ các khoá khai báo ở đây được lưu (không cho client ghi tuỳ ý).
 */
export const USER_DATA_KEYS: Partial<Record<ToolKey, readonly string[]>> = {
  "speed-typing": ["progress"],
  "listen-fill": ["progress"],
  // prompt yêu thích của AI Image Studio (ảnh lưu trên trình duyệt, không lưu ở đây)
  "ai-image-studio": ["prompts"],
  "do-dung": ["book"],
  flashcards: ["library"],
  "so-dia-chi": ["book"],
  "ghi-chu": ["notes"],
  "di-cho": ["list"],
  "thoi-quen": ["habits"],
};

/** Giới hạn mỗi bản ghi (JSON), đủ cho vài trăm lượt chơi trong lịch sử. */
export const USER_DATA_MAX_BYTES = 256 * 1024;

export function isUserDataKey(tool: string, key: string): tool is ToolKey {
  return USER_DATA_KEYS[tool as ToolKey]?.includes(key) ?? false;
}

/** JSON đã lưu (chuỗi) hoặc null nếu chưa có. */
export async function getUserToolData(userId: string, tool: ToolKey, key: string): Promise<string | null> {
  try {
    const row = await db.userToolData.findUnique({ where: { userId_tool_key: { userId, tool, key } }, select: { data: true } });
    return row ? JSON.stringify(row.data) : null;
  } catch {
    return null; // database lỗi: trò chơi vẫn chạy bằng bản đệm trên trình duyệt
  }
}

export async function putUserToolData(userId: string, tool: ToolKey, key: string, data: Prisma.InputJsonValue) {
  await db.userToolData.upsert({
    where: { userId_tool_key: { userId, tool, key } },
    create: { userId, tool, key, data },
    update: { data },
  });
}
