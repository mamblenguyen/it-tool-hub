import "server-only";
import { db } from "@/core/db";
import { serverSecret } from "@/core/secret";
import { openSecret } from "@/modules/backup/format";
import { hashRecoveryCode, matchTotp } from "./totp";

/**
 * Kiểm tra mã ở bước hai: mã 6 số (mỗi mã dùng một lần) hoặc mã dự phòng (xóa sau khi dùng).
 * Mã dự phòng không phụ thuộc khóa máy chủ, nên vẫn vào được khi đổi chuỗi kết nối database.
 */
export async function useSecondFactor(userId: string, input: string): Promise<"totp" | "recovery" | null> {
  const row = await db.twoFactor.findUnique({ where: { userId } });
  if (!row) return null;
  const code = input.replace(/\s/g, "");

  const step = matchTotp(openSecret(row.secret, serverSecret()), code);
  if (step !== null) {
    // cập nhật có điều kiện: hai yêu cầu cùng lúc với một mã thì chỉ một cái thắng
    const r = await db.twoFactor.updateMany({ where: { userId, lastStep: { lt: step } }, data: { lastStep: step } });
    return r.count ? "totp" : null;
  }

  const hash = hashRecoveryCode(code);
  if (!row.recovery.includes(hash)) return null;
  const r = await db.twoFactor.updateMany({
    where: { userId, recovery: { has: hash } },
    data: { recovery: row.recovery.filter((h) => h !== hash) },
  });
  return r.count ? "recovery" : null;
}
