import { AppError } from "@/core/errors";

/** Translates well-known Prisma errors into AppErrors. */
export function mapDbError(e: unknown, conflictMessage = "Giá trị đã tồn tại (trùng slug)"): never {
  const code = (e as { code?: string } | null)?.code;
  if (code === "P2002") throw new AppError("CONFLICT", conflictMessage, { slug: conflictMessage });
  if (code === "P2025") throw new AppError("NOT_FOUND", "Không tìm thấy dữ liệu");
  if (code === "P2003") throw new AppError("BAD_REQUEST", "Dữ liệu liên quan không tồn tại hoặc đang được sử dụng");
  throw e;
}
