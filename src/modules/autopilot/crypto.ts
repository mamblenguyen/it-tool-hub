import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Mã hóa token của tài khoản Claude/GitHub trước khi lưu DB (AES-256-GCM, định dạng "v1:<iv>:<tag>:<dữ liệu>").
 * Khóa lấy từ AUTOPILOT_SECRET_KEY (nên đặt riêng); chưa đặt thì dùng AUTOPILOT_WORKER_TOKEN để chạy được ngay.
 * Đổi khóa thì token đã lưu không giải mã được nữa: tài khoản đó sẽ báo "cần nhập lại token".
 */
function key(): Buffer {
  const material = process.env.AUTOPILOT_SECRET_KEY || process.env.AUTOPILOT_WORKER_TOKEN || "";
  if (material.length < 16) throw new Error("Chưa đặt AUTOPILOT_SECRET_KEY (hoặc AUTOPILOT_WORKER_TOKEN) nên không lưu được token tài khoản");
  return Buffer.from(hkdfSync("sha256", material, "autopilot-accounts-v1", "secret-encryption", 32));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

/** Trả null khi sai khóa hoặc dữ liệu bị sửa (không ném lỗi, để gọi nơi xử lý thành "cần nhập lại") */
export function decryptSecret(enc: string): string | null {
  try {
    const [v, iv, tag, data] = enc.split(":");
    if (v !== "v1" || !iv || !tag || !data) return null;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
