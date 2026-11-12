import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { audit } from "@/core/audit";
import { AppError } from "@/core/errors";
import { errorResponse, getDbLesson, requireEditor, requirePlayer, unpublishLesson } from "@/modules/listen-fill/server/lessons";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePlayer();
    const lesson = await getDbLesson((await params).id);
    if (!lesson) throw new AppError("NOT_FOUND", "Không tìm thấy bài nghe");
    return NextResponse.json({ lesson }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error, "get");
  }
}

/** Gỡ bài khỏi website (chỉ Biên tập nội dung). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireEditor();
    const { id } = await params;
    await unpublishLesson(id);
    await audit(user.id, "listen-fill.unpublish", "ListenLesson", id, { id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "unpublish");
  }
}
