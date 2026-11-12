import { NextResponse } from "next/server";
import { errorResponse, listDbLessons, listDbSummaries, requirePlayer } from "@/modules/listen-fill/server/lessons";

export const dynamic = "force-dynamic";

/** Danh sách rút gọn các bài đã xuất bản từ Content Studio (bài mẫu tĩnh nằm ở /listen-fill-data/manifest.json). */
export async function GET(req: Request) {
  try {
    await requirePlayer();
    // ?full=1: nội dung đầy đủ (Content Studio cần để sửa / xuất gói)
    const full = new URL(req.url).searchParams.get("full") === "1";
    return NextResponse.json({ lessons: full ? await listDbLessons() : await listDbSummaries() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error, "list");
  }
}
