"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/core/db";
import { requireUser, toolRole, type HubUser } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { parseInput } from "@/core/validation";
import { run, str } from "@/core/actions/_util";
import { lunarToSolar, plan, type Rule } from "./schedule";
import { saveSubscription, sendPush } from "./push";

async function requireReminderUser(): Promise<HubUser> {
  const user = await requireUser();
  if (!toolRole(user, "reminders")) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được dùng Nhắc việc");
  return user;
}

const schema = z.object({
  title: z.string().trim().min(1, "Nhập nội dung nhắc").max(120),
  note: z.string().trim().max(500),
  calendar: z.enum(["SOLAR", "LUNAR"]),
  repeat: z.enum(["NONE", "MONTHLY", "YEARLY"]),
  day: z.coerce.number().int().min(1, "Ngày không hợp lệ").max(31, "Ngày không hợp lệ"),
  month: z.coerce.number().int().min(1, "Tháng không hợp lệ").max(12, "Tháng không hợp lệ"),
  year: z.coerce.number().int().min(2020).max(2100),
  daysBefore: z.coerce.number().int().min(0).max(60),
  hour: z.coerce.number().int().min(0).max(23),
});

export async function addReminder(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireReminderUser();
    const input = parseInput(schema, Object.fromEntries(Object.keys(schema.shape).map((k) => [k, str(fd, k)])));
    if (input.calendar === "LUNAR") {
      if (input.day > 30) throw new AppError("VALIDATION", "Tháng âm lịch chỉ có tối đa 30 ngày", { day: "Không hợp lệ" });
      if (input.repeat === "NONE" && !lunarToSolar(input.day, input.month, input.year)) throw new AppError("VALIDATION", "Ngày âm lịch không tồn tại");
    } else if (input.day > new Date(Date.UTC(input.repeat === "NONE" ? input.year : 2028, input.month, 0)).getUTCDate() && input.repeat !== "MONTHLY") {
      throw new AppError("VALIDATION", "Ngày không tồn tại trong tháng đó", { day: "Không hợp lệ" });
    }
    const schedule = plan(input as Rule);
    if (!schedule.eventDate) throw new AppError("VALIDATION", "Ngày này đã qua. Chọn ngày khác hoặc chọn lặp lại.");
    if ((await db.reminder.count({ where: { userId: user.id } })) >= 300) throw new AppError("CONFLICT", "Tối đa 300 lời nhắc");
    await db.reminder.create({ data: { ...input, userId: user.id, ...schedule } });
    revalidatePath("/reminders");
  });
}

export async function deleteReminder(id: string): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireReminderUser();
    await db.reminder.deleteMany({ where: { id, userId: user.id } });
    revalidatePath("/reminders");
  });
}

const subscriptionSchema = z.object({ endpoint: z.string().url().max(1000), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) });

export async function enablePush(raw: unknown): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireReminderUser();
    await rateLimit(`push-sub:${user.id}`, 30, 60 * 60_000);
    await saveSubscription(user.id, parseInput(subscriptionSchema, raw));
  });
}

export async function testPush(): Promise<ActionResult<number>> {
  return run(async () => {
    const user = await requireReminderUser();
    await rateLimit(`push-test:${user.id}`, 5, 10 * 60_000);
    const sent = await sendPush(user.id, { title: "Thông báo thử", body: "Thiết bị này đã nhận được nhắc việc.", url: "/reminders" });
    if (!sent) throw new AppError("BAD_REQUEST", "Không gửi được tới thiết bị nào. Hãy bấm “Bật thông báo” lại.");
    return sent;
  });
}
