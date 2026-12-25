// Mã 6 số theo thời gian (RFC 6238, SHA-1, 30 giây) — dùng được với Google Authenticator, Microsoft Authenticator...
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) out += ALPHABET[(value >>> (bits -= 5)) & 31];
  }
  return bits ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of text) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) out.push((value >>> (bits -= 8)) & 255);
  }
  return Buffer.from(out);
}

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 30_000);

/** Trả về bước thời gian khớp (cho phép lệch 30 giây mỗi bên), hoặc null. */
export function matchTotp(secret: string, code: string, now = Date.now()): number | null {
  if (!secret || !/^\d{6}$/.test(code)) return null;
  const given = Buffer.from(code);
  for (const d of [0, -1, 1]) {
    const step = currentStep(now) + d;
    if (timingSafeEqual(given, Buffer.from(totpCode(secret, step)))) return step;
  }
  return null;
}

export const newTotpSecret = () => base32Encode(randomBytes(20));

export const otpauthUrl = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent("IT Tool Hub")}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent("IT Tool Hub")}`;

/** Mã dự phòng dùng một lần, dạng XXXXX-XXXXX. */
export const newRecoveryCodes = () =>
  Array.from({ length: 8 }, () => {
    const s = base32Encode(randomBytes(7)).slice(0, 10);
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });

export const hashRecoveryCode = (code: string) =>
  createHash("sha256").update(code.toUpperCase().replace(/[^A-Z2-7]/g, "")).digest("hex");
