import { NextResponse } from "next/server";
import { requireAutomation, setAutomationValue } from "@/core/automation";
import { api } from "@/modules/blog/api";

export const dynamic = "force-dynamic";

/** n8n báo đã tải bản sao lên Google Drive xong; trang quản trị dựa vào mốc này để cảnh báo. */
export function POST(req: Request) {
  return api(async () => {
    await requireAutomation(req, { internalOnly: true });
    const body = (await req.json().catch(() => ({}))) as { name?: unknown };
    await setAutomationValue("LAST_BACKUP_AT", new Date().toISOString());
    await setAutomationValue("LAST_BACKUP_NAME", String(body.name ?? "").slice(0, 200) || "(không rõ tên)");
    return NextResponse.json({ ok: true });
  });
}
