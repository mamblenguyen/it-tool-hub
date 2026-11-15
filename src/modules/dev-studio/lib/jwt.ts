import { base64Decode } from "./encoder";

export type JwtHeader = {
  alg?: string;
  typ?: string;
  kid?: string;
  [key: string]: unknown;
};

export type JwtPayload = {
  iss?: string;
  sub?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  iat?: number;
  jti?: string;
  [key: string]: unknown;
};

export type JwtDecoded = {
  raw: string;
  header: JwtHeader;
  payload: JwtPayload;
  signature: string;
  headerJson: string;
  payloadJson: string;
  issuedAt?: Date;
  expiresAt?: Date;
  notBefore?: Date;
  status: "valid" | "expired" | "not_yet_valid" | "no_exp";
  statusText: string;
  remainingText?: string;
};

function base64UrlDecode(str: string): string {
  let output = str.replace(/-/g, "+").replace(/_/g, "/");
  switch (output.length % 4) {
    case 0:
      break;
    case 2:
      output += "==";
      break;
    case 3:
      output += "=";
      break;
    default:
      throw new Error("Chuỗi base64url không đúng độ dài.");
  }
  return base64Decode(output);
}

export function decodeJwt(rawToken: string): JwtDecoded {
  const token = rawToken.trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("JWT không hợp lệ: phải có đúng 3 phần ngăn cách bởi dấu chấm (header.payload.signature).");
  }

  let header: JwtHeader;
  let payload: JwtPayload;
  let headerJson = "";
  let payloadJson = "";

  try {
    headerJson = base64UrlDecode(parts[0]);
    header = JSON.parse(headerJson);
  } catch {
    throw new Error("Không thể giải mã Header của JWT.");
  }

  try {
    payloadJson = base64UrlDecode(parts[1]);
    payload = JSON.parse(payloadJson);
  } catch {
    throw new Error("Không thể giải mã Payload của JWT.");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  let issuedAt: Date | undefined;
  let expiresAt: Date | undefined;
  let notBefore: Date | undefined;

  if (typeof payload.iat === "number") issuedAt = new Date(payload.iat * 1000);
  if (typeof payload.exp === "number") expiresAt = new Date(payload.exp * 1000);
  if (typeof payload.nbf === "number") notBefore = new Date(payload.nbf * 1000);

  let status: JwtDecoded["status"] = "no_exp";
  let statusText = "Không có thời hạn hết hạn (exp)";
  let remainingText: string | undefined;

  if (payload.nbf && payload.nbf > nowSec) {
    status = "not_yet_valid";
    const diff = payload.nbf - nowSec;
    statusText = `Chưa có hiệu lực (còn ${formatDuration(diff)})`;
  } else if (payload.exp) {
    const diff = payload.exp - nowSec;
    if (diff < 0) {
      status = "expired";
      statusText = `Đã hết hạn (${formatDuration(Math.abs(diff))} trước)`;
    } else {
      status = "valid";
      statusText = "Đang có hiệu lực";
      remainingText = `Còn ${formatDuration(diff)}`;
    }
  }

  return {
    raw: token,
    header,
    payload,
    signature: parts[2],
    headerJson: JSON.stringify(header, null, 2),
    payloadJson: JSON.stringify(payload, null, 2),
    issuedAt,
    expiresAt,
    notBefore,
    status,
    statusText,
    remainingText,
  };
}

export async function verifyJwtHmacSha256(token: string, secret: string): Promise<boolean> {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || !secret) return false;
  const data = `${parts[0]}.${parts[1]}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: { name: "SHA-256" } },
    false,
    ["sign"]
  );
  const signatureBuf = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  const signatureBytes = new Uint8Array(signatureBuf);
  let bin = "";
  for (let i = 0; i < signatureBytes.length; i++) bin += String.fromCharCode(signatureBytes[i]);
  const expectedSig = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return expectedSig === parts[2];
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} giây`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} phút`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  if (hr < 24) return `${hr} giờ ${remMin > 0 ? `${remMin} phút` : ""}`.trim();
  const day = Math.floor(hr / 24);
  const remHr = hr % 24;
  return `${day} ngày ${remHr > 0 ? `${remHr} giờ` : ""}`.trim();
}
