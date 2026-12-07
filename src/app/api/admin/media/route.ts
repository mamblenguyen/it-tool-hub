import { NextResponse } from "next/server";
import { db } from "@/core/db";
import { assertSameOrigin, requirePermission } from "@/modules/docs/auth/session";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { rateLimit } from "@/core/rate-limit";
import { audit } from "@/core/audit";

const MAX_BYTES = 2 * 1024 * 1024;

/** Identify the real type from magic bytes instead of trusting the client MIME. */
function sniff(b: Buffer): string | null {
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 6 && b.subarray(0, 4).toString("ascii") === "GIF8") return "image/gif";
  if (b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requirePermission("content:write");
    await rateLimit(`media:${user.id}`, 30, 60_000);
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) throw new AppError("VALIDATION", "Thiếu file");
    if (file.size > MAX_BYTES) throw new AppError("VALIDATION", "Ảnh tối đa 2MB");
    const data = Buffer.from(await file.arrayBuffer());
    const mime = sniff(data);
    if (!mime) throw new AppError("VALIDATION", "Chỉ chấp nhận PNG, JPEG, GIF, WebP");
    const alt = typeof fd.get("alt") === "string" ? String(fd.get("alt")).slice(0, 200) : null;
    const media = await db.media.create({
      data: { filename: file.name.replace(/[^\w.\- ]/g, "_").slice(0, 120), mime, size: data.length, alt, data, uploadedById: user.id, workspaceId: user.workspaceId },
    });
    await audit(user.id, "media.upload", "Media", media.id, { mime, size: data.length });
    return NextResponse.json({ id: media.id, url: `/api/media/${media.id}` }, { status: 201 });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("media upload failed", { error: e });
    return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
  }
}
