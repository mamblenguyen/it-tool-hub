import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { DEFAULT_IMAGE_MODEL } from "@/modules/blog/cover-model";
import { isPrivateIp } from "@/modules/docs/services/try-it";

/** Cổng cho n8n. Cài đặt lưu ở ToolSetting, tool = "automation". Chỉ lưu bản băm của khóa. */
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function automationSettings() {
  const rows = await db.toolSetting.findMany({ where: { tool: "automation" }, select: { key: true, value: true } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  return { keyHash: get("API_KEY_HASH"), model: get("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL, imageKey: get("GEMINI_IMAGE_KEY"), imageModel: get("GEMINI_IMAGE_MODEL") || DEFAULT_IMAGE_MODEL, lastBackupAt: get("LAST_BACKUP_AT"), lastBackupName: get("LAST_BACKUP_NAME") };
}

export async function setAutomationValue(key: string, value: string, secret = false) {
  await db.toolSetting.upsert({ where: { tool_key: { tool: "automation", key } }, create: { tool: "automation", key, value, secret }, update: { value } });
}

/** Tạo khóa mới (khóa cũ hết hiệu lực). Giá trị chỉ trả về đúng một lần. */
export async function createApiKey(): Promise<string> {
  const key = `hub_${randomBytes(32).toString("base64url")}`;
  await setAutomationValue("API_KEY_HASH", hash(key), true);
  return key;
}

/**
 * Yêu cầu có đến từ trong máy chủ không (n8n trong Docker gọi thẳng cổng của app)?
 * Qua Caddy thì X-Forwarded-For là IP thật của khách (Caddy ghi đè, không giả được) và Host là tên miền.
 */
export function isInternalRequest(req: Request): boolean {
  const from = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim().replace(/^::ffff:/, "") ?? "";
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  const privateFrom = !from || (isIP(from) > 0 && isPrivateIp(from));
  const privateHost = host === "localhost" || (isIP(host) > 0 && isPrivateIp(host));
  return privateFrom && privateHost;
}

export async function requireAutomation(req: Request, opts: { internalOnly?: boolean } = {}) {
  // không tiết lộ cổng nội bộ với người ngoài
  if (opts.internalOnly && !isInternalRequest(req)) throw new AppError("NOT_FOUND", "Không tìm thấy");
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { keyHash } = await automationSettings();
  const ok = !!keyHash && !!given && timingSafeEqual(Buffer.from(hash(given)), Buffer.from(keyHash));
  if (!ok) {
    await rateLimit(`automation-fail:${req.headers.get("x-forwarded-for") ?? "local"}`, 20, 15 * 60_000);
    throw new AppError("UNAUTHENTICATED", "Sai khóa API");
  }
}
