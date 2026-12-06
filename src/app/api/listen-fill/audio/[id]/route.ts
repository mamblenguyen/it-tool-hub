import { db } from "@/core/db";
import { errorResponse, requirePlayer } from "@/modules/listen-fill/server/lessons";
import { resolveAudioRange } from "@/modules/listen-fill/server/audio-range";
import { readAudioSlice } from "@/modules/listen-fill/server/audio-slice";

export const dynamic = "force-dynamic";

/**
 * Phát audio bài nghe. Hỗ trợ HTTP Range (tua, phát từng đoạn câu hỏi) — trình duyệt luôn xin theo Range với thẻ <audio>.
 *
 * Chỉ đọc đúng đoạn byte cần trả từ database (substring ở phía Postgres). Trước đây mỗi request kéo cả file về rồi mới cắt,
 * nên mỗi lần tua tốn cả file lưu lượng mạng của database (gói free chỉ có 5 GB/tháng).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePlayer();
    const { id } = await params;
    const meta = await db.listenAudio.findUnique({ where: { id }, select: { mime: true, size: true } });
    if (!meta) return new Response("Not found", { status: 404 });
    const headers = {
      "Content-Type": meta.mime,
      "Accept-Ranges": "bytes",
      // bài có thể được cập nhật (file mới có id mới), nên cache theo id là an toàn
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    };

    const slice = resolveAudioRange(req.headers.get("range"), meta.size);
    if (slice.status === 416) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${meta.size}` } });

    const length = slice.end - slice.start + 1;
    if (length <= 0) return new Response(new Uint8Array(0), { headers: { ...headers, "Content-Length": "0" } });
    const chunk = await readAudioSlice(id, slice.start, length);
    if (!chunk) return new Response("Not found", { status: 404 });

    if (slice.status === 200) return new Response(chunk, { headers: { ...headers, "Content-Length": String(chunk.length) } });
    return new Response(chunk, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${slice.start}-${slice.end}/${meta.size}`, "Content-Length": String(chunk.length) },
    });
  } catch (error) {
    return errorResponse(error, "audio");
  }
}
