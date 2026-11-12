import { NextResponse } from "next/server";
import { db } from "@/core/db";
import { canViewSpaceId } from "@/modules/docs/auth/access";
import { assertSameOrigin, clientIp } from "@/modules/docs/auth/session";
import { rateLimit } from "@/core/rate-limit";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { feedbackInput, parseInput } from "@/modules/docs/lib/validation";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await rateLimit(`feedback:${await clientIp()}`, 10, 60_000);
    const input = parseInput(feedbackInput, await req.json().catch(() => null));
    // Only published documents the caller is allowed to read can receive feedback.
    const doc = await db.document.findFirst({ where: { id: input.documentId, status: "PUBLISHED" }, select: { id: true, spaceId: true } });
    if (!doc || !(await canViewSpaceId(doc.spaceId))) throw new AppError("NOT_FOUND", "Không tìm thấy tài liệu");
    await db.feedback.create({ data: input });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message, fields: e.details }, { status: e.status });
    logger.error("feedback failed", { error: e });
    return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
  }
}
