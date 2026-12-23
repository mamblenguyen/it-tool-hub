import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { NEWS_ENABLED } from "@/core/features";
import { logger } from "@/core/logger";
import { collectIfDue } from "@/modules/news/collector";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron gọi mỗi ngày một lần (vercel.json). Nếu đặt biến môi trường CRON_SECRET, Vercel tự gửi kèm
 * `Authorization: Bearer <CRON_SECRET>` và cổng chỉ nhận đúng giá trị đó; chưa đặt thì cổng vẫn an toàn vì chỉ chạy khi
 * "đến hạn" (bật tự động, chưa chạy hôm nay, cách lần trước ≥ 30 phút) và có khóa chống chạy chồng.
 */
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return true;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!NEWS_ENABLED) return NextResponse.json({ ran: false, reason: "Bản tin đang tắt" }, { status: 404 });
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await collectIfDue();
    return NextResponse.json(r ?? { ran: false, reason: "Chưa đến hạn hoặc đang tắt tự động" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    logger.error("news cron failed", { error: e });
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
