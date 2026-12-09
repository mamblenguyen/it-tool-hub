import { requireAutomation } from "@/core/automation";
import { dumpDatabase } from "@/core/backup";
import { api } from "@/modules/blog/api";

export const dynamic = "force-dynamic";

/** Bản sao database cho n8n tải lên Google Drive. Chỉ gọi được từ trong máy chủ. */
export function GET(req: Request) {
  return api(async () => {
    await requireAutomation(req, { internalOnly: true });
    const { data, name } = await dumpDatabase();
    return new Response(data as unknown as BodyInit, {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
    });
  });
}
