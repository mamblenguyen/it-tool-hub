import type { NextRequest } from "next/server";
import { launchTarget } from "./target";

export const dynamic = "force-dynamic";

/** `start_url` của app cài đặt (src/app/manifest.ts). Đường dẫn tương đối để không phụ thuộc host sau proxy. */
export function GET(req: NextRequest) {
  return new Response(null, { status: 307, headers: { Location: `${launchTarget(req.headers.get("user-agent") ?? "")}?source=pwa`, "Cache-Control": "no-store" } });
}
