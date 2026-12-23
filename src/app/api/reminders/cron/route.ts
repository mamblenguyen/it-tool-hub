import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { logger } from "@/core/logger";
import { dispatchReminders } from "@/modules/reminders/dispatch";
import { endOfVNDay } from "@/modules/reminders/schedule";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Máy chủ chạy liên tục (VPS) tự quét mỗi phút (src/instrumentation.ts). Vercel không có tiến trình nền:
 * - Vercel Cron (vercel.json) gọi mỗi sáng: gửi luôn mọi lời nhắc của cả ngày hôm đó.
 * - Dịch vụ hẹn giờ ngoài gọi `?exact=1` vài chục phút một lần: chỉ gửi lời nhắc đã tới giờ.
 * Đặt CRON_SECRET thì phải gửi kèm `Authorization: Bearer <CRON_SECRET>`; chưa đặt thì chỉ nhận cron mỗi sáng.
 */
function hasSecret(req: Request, secret: string) {
  const a = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret && !hasSecret(req, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const exact = !!secret && new URL(req.url).searchParams.get("exact") === "1";
  try {
    const sent = await dispatchReminders(exact ? new Date() : endOfVNDay());
    return NextResponse.json({ sent }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    logger.error("reminder cron failed", { error: e });
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
