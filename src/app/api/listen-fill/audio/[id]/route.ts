import { db } from "@/core/db";
import { errorResponse, requirePlayer } from "@/modules/listen-fill/server/lessons";

export const dynamic = "force-dynamic";

/** Vercel từ chối response lớn hơn ~4.5MB: mỗi đoạn Range trả tối đa chừng này (trình duyệt tự xin đoạn tiếp theo). */
const MAX_CHUNK = 4 * 1024 * 1024;

/**
 * Phát audio bài nghe. Hỗ trợ HTTP Range (tua, phát từng đoạn câu hỏi) — trình duyệt luôn xin theo Range với thẻ <audio>.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePlayer();
    const { id } = await params;
    const audio = await db.listenAudio.findUnique({ where: { id }, select: { mime: true, size: true, data: true } });
    if (!audio) return new Response("Not found", { status: 404 });
    const bytes = new Uint8Array(audio.data);
    const headers = {
      "Content-Type": audio.mime,
      "Accept-Ranges": "bytes",
      // bài có thể được cập nhật (file mới có id mới), nên cache theo id là an toàn
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    };

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (!range && bytes.length <= MAX_CHUNK) {
      return new Response(bytes, { headers: { ...headers, "Content-Length": String(bytes.length) } });
    }
    let start = range?.[1] ? Number(range[1]) : 0;
    let end = range?.[2] ? Number(range[2]) : bytes.length - 1;
    if (range && !range[1] && range[2]) {
      // "bytes=-500": 500 byte cuối
      start = Math.max(0, bytes.length - Number(range[2]));
      end = bytes.length - 1;
    }
    if (start >= bytes.length || start > end) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${bytes.length}` } });
    }
    end = Math.min(end, bytes.length - 1, start + MAX_CHUNK - 1);
    return new Response(bytes.subarray(start, end + 1), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${bytes.length}`, "Content-Length": String(end - start + 1) },
    });
  } catch (error) {
    return errorResponse(error, "audio");
  }
}
