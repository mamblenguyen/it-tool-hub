"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/core/db";
import { requireSuperAdmin } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { parseInput } from "@/core/validation";
import { run, str } from "@/core/actions/_util";
import { addMissingLibraryLetters, ensureDefaultLetters, loadLibraryLetters } from "./service";
import { MAX_BODY, MAX_LETTERS, MIN_BODY, parseLetters } from "./model";

const letterSchema = z.object({
  title: z.string().trim().max(200),
  body: z.string().trim().min(MIN_BODY, "Thư quá ngắn").max(MAX_BODY, "Thư quá dài"),
  author: z.string().trim().max(120),
});

const refresh = () => {
  revalidatePath("/admin/letters");
  revalidatePath("/today");
  revalidatePath("/thu", "layout");
};

/** Số thứ tự kế tiếp. Hai yêu cầu cùng lúc có thể tranh nhau một số: bên thua gặp lỗi trùng và được báo thử lại. */
const nextNumber = async () => ((await db.letter.aggregate({ _max: { number: true } }))._max.number ?? 0) + 1;

export async function saveLetter(id: string | null, fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const input = parseInput(letterSchema, Object.fromEntries(Object.keys(letterSchema.shape).map((k) => [k, str(fd, k)])));
    const active = fd.get("active") === "on";
    if (id) {
      if (!(await db.letter.findUnique({ where: { id }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Không tìm thấy thư");
      await db.letter.update({ where: { id }, data: { ...input, active } });
    } else {
      await ensureDefaultLetters();
      if ((await db.letter.count()) >= MAX_LETTERS) throw new AppError("CONFLICT", `Tối đa ${MAX_LETTERS} thư`);
      await db.letter.create({ data: { ...input, active, number: await nextNumber() } }).catch(() => {
        throw new AppError("CONFLICT", "Có người vừa thêm thư cùng lúc, hãy bấm lưu lại");
      });
    }
    await audit(me.id, "tool.letter_save", "Letter", id ?? "new");
    refresh();
  });
}

export async function deleteLetter(id: string): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    await db.letter.deleteMany({ where: { id } });
    await audit(me.id, "tool.letter_delete", "Letter", id);
    refresh();
  });
}

/** Nhập hàng loạt từ ô dán (xem định dạng ở src/modules/letters/model.ts). Trả về số thư đã thêm. */
export async function importLetters(fd: FormData): Promise<ActionResult<{ added: number; skipped: string[] }>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    if (fd.get("rights") !== "on") throw new AppError("VALIDATION", "Hãy xác nhận bạn có quyền sử dụng nội dung này", { rights: "Bắt buộc" });
    const { letters, skipped } = parseLetters(str(fd, "text"));
    if (!letters.length) throw new AppError("VALIDATION", skipped.length ? `Không thư nào hợp lệ: ${skipped.map((s) => `thư ${s.index} ${s.reason}`).join("; ")}` : "Chưa có thư nào. Các thư cách nhau bằng một dòng chỉ có ---", { text: "Không có thư" });
    await ensureDefaultLetters();
    const existing = await db.letter.count();
    if (existing + letters.length > MAX_LETTERS) throw new AppError("CONFLICT", `Tối đa ${MAX_LETTERS} thư (đang có ${existing}, định thêm ${letters.length})`);
    const start = await nextNumber();
    await db.letter.createMany({ data: letters.map((l, i) => ({ ...l, number: start + i })) });
    await audit(me.id, "tool.letter_import", "Letter", "bulk", { added: letters.length });
    refresh();
    return { added: letters.length, skipped: skipped.map((s) => `Thư ${s.index} ${s.reason}`) };
  });
}

/** Nạp lại bộ thư của Hub (chỉ khi danh sách đang trống). */
export async function addLibraryLetters(): Promise<ActionResult<number>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const added = await loadLibraryLetters();
    if (!added) throw new AppError("CONFLICT", "Đã có thư rồi, bộ thư của Hub chỉ nạp lại khi danh sách đang trống");
    await audit(me.id, "tool.letter_library", "Letter", "bulk", { added });
    refresh();
    return added;
  });
}

/** Thêm các thư của Hub còn thiếu vào danh sách đang có (không đụng tới thư đã có, kể cả thư đã sửa). */
export async function addMissingLetters(): Promise<ActionResult<number>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const added = await addMissingLibraryLetters();
    if (!added) throw new AppError("CONFLICT", "Danh sách đã có đủ các thư của Hub");
    await audit(me.id, "tool.letter_add_missing", "Letter", "bulk", { added });
    refresh();
    return added;
  });
}
