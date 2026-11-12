import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { audit } from "@/core/audit";
import { AppError } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { configNumber, getToolConfig } from "@/core/tool-settings";
import { errorResponse, publishLesson, requireEditor, sniffAudio } from "@/modules/listen-fill/server/lessons";

export const dynamic = "force-dynamic";

/**
 * Xuất bản một bài từ Content Studio: multipart với `lesson` (JSON) và `audio` (file, tuỳ chọn).
 * Trên Vercel cả request phải dưới ~4.5MB, nên audio tối đa LISTEN_FILL_MAX_AUDIO_MB (≤ 4MB trên Vercel).
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireEditor();
    await rateLimit(`listen-fill-publish:${user.id}`, 30, 60_000);

    const fd = await req.formData();
    const raw = fd.get("lesson");
    if (typeof raw !== "string" || raw.length > 1_000_000) throw new AppError("VALIDATION", "Thiếu dữ liệu bài nghe");
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new AppError("VALIDATION", "Dữ liệu bài nghe không đúng JSON");
    }

    let audio: { data: Buffer; mime: string } | null = null;
    const file = fd.get("audio");
    if (file instanceof File && file.size > 0) {
      const maxMb = configNumber(await getToolConfig("listen-fill"), "LISTEN_FILL_MAX_AUDIO_MB");
      if (file.size > maxMb * 1024 * 1024) throw new AppError("VALIDATION", `File audio lớn hơn ${maxMb} MB. Hãy nén MP3 ở 64 kbps rồi thử lại.`);
      const data = Buffer.from(await file.arrayBuffer());
      const mime = sniffAudio(data);
      if (!mime) throw new AppError("VALIDATION", "Chỉ nhận MP3, M4A, OGG, WAV hoặc WEBM");
      audio = { data, mime };
    }

    const lesson = await publishLesson(input, audio, user.id);
    await audit(user.id, "listen-fill.publish", "ListenLesson", lesson.id, { id: lesson.id, title: lesson.title, audio: audio ? audio.data.length : null });
    return NextResponse.json({ ok: true, lesson });
  } catch (error) {
    return errorResponse(error, "publish");
  }
}
