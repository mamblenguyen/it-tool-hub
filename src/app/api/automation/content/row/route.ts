import { NextResponse } from "next/server";
import { automationSettings, requireAutomation } from "@/core/automation";
import { api } from "@/modules/blog/api";
import { planRow, type Row } from "@/modules/blog/content";

export const dynamic = "force-dynamic";

/** n8n gửi một dòng của sheet; trả về việc cần làm (generate / update / skip). */
export function POST(req: Request) {
  return api(async () => {
    await requireAutomation(req);
    const row = (await req.json().catch(() => ({}))) as Row;
    const { model } = await automationSettings();
    return NextResponse.json(await planRow(row, model));
  });
}
