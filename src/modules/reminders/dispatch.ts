import "server-only";
import { db } from "@/core/db";
import { logger } from "@/core/logger";
import { plan, type Rule } from "./schedule";
import { sendPush, type PushMessage } from "./push";

const dmy = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/**
 * Gửi mọi lời nhắc đã tới giờ. Mỗi lời nhắc được "nhận việc" bằng một câu UPDATE có điều kiện trước khi gửi,
 * nên chạy chồng (hoặc nhiều máy chủ) không gửi hai lần.
 */
export async function dispatchReminders(now = new Date(), send: (userId: string, m: PushMessage) => Promise<unknown> = sendPush): Promise<number> {
  const due = await db.reminder.findMany({ where: { notifyAt: { lte: now }, user: { active: true } }, orderBy: { notifyAt: "asc" }, take: 200 });
  let count = 0;
  for (const r of due) {
    const event = r.eventDate;
    const next = event ? plan(r as Rule, now, new Date(event.getTime() + 86_400_000)) : { eventDate: null, notifyAt: null };
    // lời nhắc một lần: giữ eventDate để vẫn hiện trong danh sách
    const claimed = await db.reminder.updateMany({
      where: { id: r.id, notifyAt: r.notifyAt },
      data: { notifyAt: next.notifyAt, eventDate: next.eventDate ?? event },
    });
    if (!claimed.count) continue;
    count++;
    const when = !event ? "" : r.daysBefore ? `Còn ${r.daysBefore} ngày (${dmy(event)})` : `Hôm nay ${dmy(event)}`;
    await send(r.userId, { title: r.title, body: [when, r.note].filter(Boolean).join(" · "), url: "/reminders" }).catch((e) => logger.warn("reminder push failed", { error: e }));
  }
  return count;
}
