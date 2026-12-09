import "server-only";
import { NextResponse } from "next/server";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";

/** Bọc route cho n8n: lỗi trả về JSON, không lộ chi tiết hệ thống. */
export async function api(body: () => Promise<Response>): Promise<Response> {
  try {
    return await body();
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("automation api failed", { error: e });
    return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
  }
}
