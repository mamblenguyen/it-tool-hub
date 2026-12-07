import { NextResponse } from "next/server";
import { getCurrentUser, clientIp } from "@/modules/docs/auth/session";
import { memberSpaceIds } from "@/modules/docs/auth/access";
import { getCurrentUser as getHubUser } from "@/core/auth/session";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";
import { rateLimit } from "@/core/rate-limit";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { logEmptyQuery, search } from "@/modules/docs/services/search";

export async function GET(req: Request) {
  try {
    await rateLimit(`search:${await clientIp()}`, 60, 60_000);
    const q = new URL(req.url).searchParams.get("q") ?? "";
    // Results are limited to the public projects of the caller's workspace plus the projects they belong to.
    const scope = await memberSpaceIds(await getCurrentUser());
    const workspaceId = (await getHubUser())?.workspaceId ?? INTERNAL_WORKSPACE_ID;
    const results = await search(q, { scope, workspaceId });
    // the "missing documentation" statistics belong to the internal workspace only
    if (workspaceId === INTERNAL_WORKSPACE_ID && q.trim().length >= 3 && results.docs.length + results.endpoints.length === 0) {
      logEmptyQuery(q).catch((e) => logger.warn("logEmptyQuery failed", { error: e }));
    }
    return NextResponse.json(results, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("search failed", { error: e });
    return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
  }
}
