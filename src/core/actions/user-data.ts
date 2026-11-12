"use server";

import { requireUser, toolRole } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { run } from "@/core/actions/_util";
import { isUserDataKey, putUserToolData, USER_DATA_MAX_BYTES } from "@/core/user-data";

/**
 * Lưu dữ liệu riêng của người dùng trong một tool (tiến độ trò chơi). Client gửi cả bản JSON (đã gộp sẵn);
 * server kiểm tra quyền dùng tool, khoá hợp lệ, kích thước và JSON đúng dạng object.
 */
export async function saveUserToolData(tool: string, key: string, raw: string): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireUser();
    if (!isUserDataKey(tool, key)) throw new AppError("VALIDATION", "Khoá dữ liệu không hợp lệ");
    if (!toolRole(user, tool)) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng công cụ này");
    if (typeof raw !== "string" || Buffer.byteLength(raw) > USER_DATA_MAX_BYTES) throw new AppError("VALIDATION", "Dữ liệu quá lớn");
    await rateLimit(`user-data:${user.id}`, 120, 60_000);
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new AppError("VALIDATION", "Dữ liệu không đúng định dạng");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new AppError("VALIDATION", "Dữ liệu không đúng định dạng");
    await putUserToolData(user.id, tool, key, data as object);
  });
}
