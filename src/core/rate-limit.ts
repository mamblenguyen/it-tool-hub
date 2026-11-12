import "server-only";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";

/**
 * Fixed-window limiter stored in PostgreSQL (table RateLimit), so every serverless instance shares the same
 * counters — no Redis needed. One atomic upsert per call.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<void> {
  // "resetAt" is a `timestamp` (no time zone) holding UTC, like every Prisma DateTime. Compute and compare it in
  // UTC inside SQL: a bare now() would follow the server's TimeZone setting (e.g. +07 on a local install).
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + (${Math.round(windowMs)}::int * interval '1 millisecond'))
    ON CONFLICT ("key") DO UPDATE SET
      "count"   = CASE WHEN "RateLimit"."resetAt" < (now() AT TIME ZONE 'UTC') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < (now() AT TIME ZONE 'UTC') THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  // Occasionally drop expired rows so the table stays small.
  if (Math.random() < 0.01) await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 60 * 60_000) } } });
  if ((rows[0]?.count ?? 0) > limit) throw new AppError("RATE_LIMITED", "Quá nhiều yêu cầu, vui lòng thử lại sau");
}

/** Clears a counter (e.g. after a successful login). */
export async function clearRateLimit(key: string) {
  await db.rateLimit.deleteMany({ where: { key } });
}

export async function resetRateLimits() {
  await db.rateLimit.deleteMany({});
}
