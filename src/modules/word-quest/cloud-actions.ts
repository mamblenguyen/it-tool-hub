"use server";

// Bản lưu 365 Word Quest theo tài khoản (bảng UserToolData, tool "word-quest", khoá "save"), để đổi máy không phải
// chơi lại. Trình duyệt vẫn giữ bản trên máy (IndexedDB) để chơi được khi mất mạng; xem storage/cloud-sync.ts.
import { requireUser, toolRole } from "@/core/auth/session";
import { db } from "@/core/db";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { run } from "@/core/actions/_util";
import { parseSave } from "./storage/save-schema";

const TOOL = "word-quest";
const KEY = "save";
/** Sổ từ vựng lớn dần theo số từ đã chơi; 1 MB đủ cho hàng nghìn từ mà vẫn dưới giới hạn request của Vercel. */
const MAX_BYTES = 1024 * 1024;

async function player() {
  const user = await requireUser();
  if (!toolRole(user, TOOL)) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng công cụ này");
  return user;
}

const where = (userId: string) => ({ userId_tool_key: { userId, tool: TOOL, key: KEY } });

/** Bản lưu trên tài khoản (JSON) hoặc null nếu chưa có. */
export async function loadCloudSave(): Promise<ActionResult<string | null>> {
  return run(async () => {
    const user = await player();
    const row = await db.userToolData.findUnique({ where: where(user.id), select: { data: true } });
    return row ? JSON.stringify(row.data) : null;
  });
}

export type PushResult = { status: "saved" } | { status: "conflict"; cloud: string };

/**
 * Lưu bản mới lên tài khoản, chỉ khi bản đang có trên tài khoản đúng là bản `base` mà thiết bị này biết (savedAt).
 * Nếu thiết bị khác đã lưu trước, trả về bản đó để người chơi chọn: không bao giờ âm thầm ghi đè tiến trình.
 */
export async function pushCloudSave(raw: string, base: string | null): Promise<ActionResult<PushResult>> {
  return run(async () => {
    const user = await player();
    if (typeof raw !== "string" || Buffer.byteLength(raw) > MAX_BYTES) throw new AppError("VALIDATION", "Bản lưu quá lớn");
    if (base !== null && typeof base !== "string") throw new AppError("VALIDATION", "Dữ liệu không hợp lệ");
    await rateLimit(`word-quest-save:${user.id}`, 60, 60_000);
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new AppError("VALIDATION", "Bản lưu không đúng định dạng");
    }
    const parsed = parseSave(json);
    if (!parsed.ok) throw new AppError("VALIDATION", parsed.error);
    const data = parsed.save;

    const conflict = async (): Promise<PushResult> => {
      const row = await db.userToolData.findUnique({ where: where(user.id), select: { data: true } });
      return { status: "conflict", cloud: JSON.stringify(row?.data ?? null) };
    };

    if (base === null) {
      try {
        await db.userToolData.create({ data: { userId: user.id, tool: TOOL, key: KEY, data } });
        return { status: "saved" };
      } catch {
        // đã có bản trên tài khoản (thiết bị khác lưu trước)
        return conflict();
      }
    }
    // so sánh và ghi trong một câu lệnh: hai thiết bị lưu cùng lúc thì chỉ một bên thắng, bên kia nhận "conflict"
    const { count } = await db.userToolData.updateMany({ where: { userId: user.id, tool: TOOL, key: KEY, data: { path: ["savedAt"], equals: base } }, data: { data } });
    if (count === 1) return { status: "saved" };
    const exists = await db.userToolData.findUnique({ where: where(user.id), select: { userId: true } });
    if (!exists) {
      // bản trên tài khoản đã bị xoá (vd tài khoản được dọn dữ liệu): tạo lại
      try {
        await db.userToolData.create({ data: { userId: user.id, tool: TOOL, key: KEY, data } });
        return { status: "saved" };
      } catch {
        return conflict();
      }
    }
    return conflict();
  });
}
