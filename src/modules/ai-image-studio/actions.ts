"use server";
// Lưu / xoá API key Gemini RIÊNG của người đang đăng nhập (dùng cho mô hình trả phí). Key không bao giờ được trả lại client.
import { requireUser, toolRole } from "@/core/auth/session";
import { run } from "@/core/actions/_util";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { getStudioConfig } from "./config";
import { deleteGeminiKey, setGeminiKey, verifyGeminiKey } from "./gemini";

async function requireStudioUser() {
  const user = await requireUser();
  if (!toolRole(user, "ai-image-studio")) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng AI Image Studio");
  return user;
}

/** `acceptedCost` phải là true: người dùng đã tick xác nhận hiểu rằng Google tính phí vào tài khoản của key. */
export async function saveGeminiKey(key: string, acceptedCost: boolean): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireStudioUser();
    await rateLimit(`ai-studio-gemini-key:${user.id}`, 10, 60_000);
    if (!(await getStudioConfig()).gemini.enabled) throw new AppError("FORBIDDEN", "Quản trị đã tắt Gemini trên Hub này.");
    if (acceptedCost !== true) throw new AppError("VALIDATION", "Bạn cần xác nhận đã hiểu việc dùng Gemini sẽ bị Google tính phí.");
    const trimmed = typeof key === "string" ? key.trim() : "";
    if (!/^[\w.-]{20,200}$/.test(trimmed)) throw new AppError("VALIDATION", "API key không đúng định dạng.");
    await verifyGeminiKey(trimmed);
    await setGeminiKey(user.id, trimmed);
  });
}

export async function removeGeminiKey(): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireStudioUser();
    await deleteGeminiKey(user.id);
  });
}
