"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/core/db";
import { requireUser, toolRole, type HubUser } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { parseInput } from "@/core/validation";
import { run, str } from "@/core/actions/_util";

async function requireExpenseUser(): Promise<HubUser> {
  const user = await requireUser();
  if (!toolRole(user, "expense")) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được dùng Sổ thu chi");
  return user;
}

const schema = z.object({
  kind: z.enum(["IN", "OUT"]),
  // chấp nhận "1.200.000" hoặc "1,200,000"
  amount: z.string().transform((v) => Number(v.replace(/[.,\s]/g, ""))).pipe(z.number({ message: "Nhập số tiền" }).int("Nhập số tiền").positive("Nhập số tiền").max(2_000_000_000, "Số tiền quá lớn")),
  category: z.string().trim().min(1, "Chọn nhóm").max(40),
  note: z.string().trim().max(200),
  date: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/, "Ngày không hợp lệ"),
});

export async function addExpense(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireExpenseUser();
    await rateLimit(`expense:${user.id}`, 120, 10 * 60_000);
    const input = parseInput(schema, Object.fromEntries(Object.keys(schema.shape).map((k) => [k, str(fd, k)])));
    const date = new Date(`${input.date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new AppError("VALIDATION", "Ngày không hợp lệ");
    await db.expense.create({ data: { ...input, date, userId: user.id } });
    revalidatePath("/expense");
  });
}

export async function deleteExpense(id: string): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireExpenseUser();
    await db.expense.deleteMany({ where: { id, userId: user.id } });
    revalidatePath("/expense");
  });
}
