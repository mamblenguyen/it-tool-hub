import { NextResponse } from "next/server";
import { databaseUrl } from "@/core/db-config";
import { classifyDbError, HEALTH_HINTS, isValidDatabaseUrl, type HealthReason } from "@/core/health";
import { logger } from "@/core/logger";

export const dynamic = "force-dynamic";

function failure(reason: HealthReason) {
  return NextResponse.json({ status: "error", reason, hint: HEALTH_HINTS[reason] }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

/**
 * Deployment / uptime check: is the app configured and can it reach a migrated database?
 * It never returns raw error text, hosts or credentials, only a fixed reason code.
 */
export async function GET() {
  const url = databaseUrl();
  if (!url) return failure("missing_database_url");
  if (!isValidDatabaseUrl(url)) return failure("invalid_database_url");

  try {
    // Loaded lazily so a broken configuration is reported here instead of crashing the route at import time.
    const { db } = await import("@/core/db");
    await db.$queryRaw`SELECT 1`;
    await db.user.count(); // fails when the tables have not been created yet
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const reason = classifyDbError(e);
    logger.error("health check failed", { reason, error: e });
    return failure(reason);
  }
}
