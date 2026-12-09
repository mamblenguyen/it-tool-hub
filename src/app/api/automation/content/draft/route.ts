import { NextResponse } from "next/server";
import { requireAutomation } from "@/core/automation";
import { api } from "@/modules/blog/api";
import { saveDraft, type Row } from "@/modules/blog/content";

export const dynamic = "force-dynamic";

/** Nhận câu trả lời của Gemini cho một dòng: { row, response }. */
export function POST(req: Request) {
  return api(async () => {
    await requireAutomation(req);
    const input = (await req.json().catch(() => ({}))) as { row?: Row; response?: unknown };
    return NextResponse.json(await saveDraft(input.row ?? {}, input.response));
  });
}
