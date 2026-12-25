// Định dạng file sao lưu và mã hóa bí mật. Chỉ dùng node:crypto để script khôi phục trên máy dùng chung được.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

export type Backup = {
  format: 1;
  createdAt: string;
  /** Migration đã chạy ở database nguồn: database đích phải có đủ. */
  migrations: string[];
  /** tên bảng → mảng JSON do PostgreSQL tạo, giữ nguyên dạng chuỗi để không mất độ chính xác số */
  tables: Record<string, string>;
};

const MAGIC = Buffer.from("HUBBK1");

function encrypt(key: Buffer, data: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function decrypt(key: Buffer, data: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}

export function sealBackup(backup: Backup, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const key = scryptSync(passphrase, salt, 32);
  return Buffer.concat([MAGIC, salt, encrypt(key, gzipSync(JSON.stringify(backup)))]);
}

export function openBackup(file: Buffer, passphrase: string): Backup {
  if (!file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Không phải file sao lưu của Hub");
  const salt = file.subarray(MAGIC.length, MAGIC.length + 16);
  let plain: Buffer;
  try {
    plain = decrypt(scryptSync(passphrase, salt, 32), file.subarray(MAGIC.length + 16));
  } catch {
    throw new Error("Sai mật khẩu sao lưu, hoặc file đã hỏng");
  }
  return JSON.parse(gunzipSync(plain).toString("utf8")) as Backup;
}

/** Mã hóa một giá trị cài đặt trước khi lưu database. `secret` là biến chỉ có ở máy chủ. */
export function sealSecret(value: string, secret: string): string {
  return encrypt(createHash("sha256").update(`hub-backup:${secret}`).digest(), Buffer.from(value)).toString("base64");
}

/** Trả về "" khi không giải mã được (khóa máy chủ đã đổi), để trang quản trị yêu cầu nhập lại. */
export function openSecret(sealed: string, secret: string): string {
  if (!sealed) return "";
  try {
    return decrypt(createHash("sha256").update(`hub-backup:${secret}`).digest(), Buffer.from(sealed, "base64")).toString("utf8");
  } catch {
    return "";
  }
}
