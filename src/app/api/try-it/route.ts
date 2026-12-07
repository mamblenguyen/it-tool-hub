import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/core/db";
import { canViewSpaceId } from "@/modules/docs/auth/access";
import { assertSameOrigin, clientIp } from "@/modules/docs/auth/session";
import { rateLimit } from "@/core/rate-limit";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { parseInput } from "@/modules/docs/lib/validation";
import { runTryIt } from "@/modules/docs/services/try-it";

const schema = z.object({
  server: z.string().url().max(300),
  method: z.string().max(10),
  path: z.string().max(500),
  query: z.record(z.string().max(100), z.string().max(1000)).default({}),
  headers: z.record(z.string().max(100), z.string().max(4000)).default({}),
  body: z.string().max(100_000).optional(),
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await rateLimit(`tryit:${await clientIp()}`, 20, 60_000);
    const input = parseInput(schema, await req.json().catch(() => null));
    // A server of a private project may only be used by that project's members. Several projects can register the
    // same URL, so pick one the caller can see.
    const servers = await db.apiServer.findMany({ where: { url: input.server, tryItEnabled: true }, select: { spaceId: true } });
    let spaceId: string | undefined;
    for (const s of servers) {
      if (await canViewSpaceId(s.spaceId)) {
        spaceId = s.spaceId;
        break;
      }
    }
    if (servers.length && !spaceId) throw new AppError("FORBIDDEN", "Server này không được phép thử API");
    // Secrets (e.g. Authorization) are forwarded once and never logged or stored.
    const result = await runTryIt({ ...input, spaceId });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("try-it failed", { error: e });
    return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
  }
}
