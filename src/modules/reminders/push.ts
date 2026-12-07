import "server-only";
import webpush from "web-push";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";

/**
 * Máy chủ sẽ gửi POST tới `endpoint` do trình duyệt cung cấp, nên chỉ nhận địa chỉ của các dịch vụ đẩy chính thức
 * (không thì ai cũng bắt máy chủ gọi tới địa chỉ nội bộ được).
 */
export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" || [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"].some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

/** Cặp khóa VAPID tự sinh lần đầu và lưu trong database: không phải cấu hình gì trên máy chủ. */
export async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => {
    const rows = await db.toolSetting.findMany({ where: { tool: "push" }, select: { key: true, value: true } });
    const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
    return { publicKey: get("VAPID_PUBLIC"), privateKey: get("VAPID_PRIVATE") };
  };
  const stored = await read();
  if (stored.publicKey && stored.privateKey) return stored;
  const fresh = webpush.generateVAPIDKeys();
  // skipDuplicates: hai request cùng lúc chỉ một cặp khóa được lưu, cả hai đọc lại cặp đó
  await db.toolSetting.createMany({
    data: [
      { tool: "push", key: "VAPID_PUBLIC", value: fresh.publicKey },
      { tool: "push", key: "VAPID_PRIVATE", value: fresh.privateKey, secret: true },
    ],
    skipDuplicates: true,
  });
  return read();
}

export type PushMessage = { title: string; body: string; url: string };

/** Gửi tới mọi thiết bị của một tài khoản; trả về số thiết bị nhận được. Thiết bị đã hủy đăng ký bị xóa. */
export async function sendPush(userId: string, message: PushMessage): Promise<number> {
  const subscriptions = await db.pushSubscription.findMany({ where: { userId } });
  if (!subscriptions.length) return 0;
  const keys = await vapidKeys();
  const site = process.env.SITE_URL?.startsWith("https://") ? process.env.SITE_URL : "https://example.com";
  let sent = 0;
  for (const s of subscriptions) {
    if (!isPushEndpoint(s.endpoint)) continue;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), {
        vapidDetails: { subject: site, ...keys },
        TTL: 24 * 3600,
        timeout: 10_000,
      });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.pushSubscription.deleteMany({ where: { endpoint: s.endpoint } });
      else logger.warn("push failed", { status });
    }
  }
  return sent;
}

export async function saveSubscription(userId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
  if (!isPushEndpoint(sub.endpoint)) throw new AppError("VALIDATION", "Trình duyệt này dùng dịch vụ đẩy chưa được hỗ trợ");
  // một trình duyệt chỉ thuộc tài khoản đăng nhập gần nhất
  await db.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { userId, ...sub }, update: { userId, p256dh: sub.p256dh, auth: sub.auth } });
  const old = await db.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: 10, select: { endpoint: true } });
  if (old.length) await db.pushSubscription.deleteMany({ where: { endpoint: { in: old.map((o) => o.endpoint) } } });
}
