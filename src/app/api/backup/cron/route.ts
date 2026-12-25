import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { logger } from "@/core/logger";
import { rateLimit } from "@/core/rate-limit";
import { api } from "@/modules/blog/api";
import { backupConfig, runBackup } from "@/modules/backup/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron (vercel.json) gọi mỗi đêm. Đặt CRON_SECRET thì phải gửi kèm; chưa đặt thì cổng vẫn an toàn vì
 * chỉ sao lưu khi bản gần nhất đã cũ hơn 20 giờ, và không trả về dữ liệu nào.
 */
export function GET(req: Request) {
  return api(async () => {
    const secret = process.env.CRON_SECRET ?? "";
    if (secret) {
      const a = Buffer.from(req.headers.get("authorization") ?? "");
      const b = Buffer.from(`Bearer ${secret}`);
      if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const c = await backupConfig();
    if (!c.refreshToken) return NextResponse.json({ skipped: "not-configured" });
    if (c.lastAt && Date.now() - Date.parse(c.lastAt) < 20 * 3_600_000) return NextResponse.json({ skipped: "recent" });
    await rateLimit("backup:cron", 3, 20 * 3_600_000);
    try {
      await runBackup();
    } catch (e) {
      logger.error("backup cron failed", { error: e });
      throw e;
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  });
}
