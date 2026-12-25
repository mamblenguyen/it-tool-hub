import "server-only";
import { Client } from "pg";
import { db } from "@/core/db";
import { databaseUrl, pgConfig } from "@/core/db-config";
import { AppError } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { exportDatabase } from "./dump";
import { accessToken, uploadBackup } from "./drive";
import { openSecret, sealBackup, sealSecret } from "./format";

/** Cài đặt lưu ở ToolSetting, tool = "backup". Bí mật được mã hóa bằng khóa chỉ máy chủ có. */
const TOOL = "backup";

const serverSecret = () => process.env.SETTINGS_KEY || databaseUrl() || "";

export async function backupConfig() {
  const rows = await db.toolSetting.findMany({ where: { tool: TOOL }, select: { key: true, value: true } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  const open = (k: string) => openSecret(get(k), serverSecret());
  const lastAt = get("LAST_AT");
  return {
    /** quá 36 giờ chưa có bản sao mới */
    stale: !lastAt || Date.now() - Date.parse(lastAt) > 36 * 3_600_000,
    clientId: get("CLIENT_ID"),
    clientSecret: open("CLIENT_SECRET"),
    passphrase: open("PASSPHRASE"),
    refreshToken: open("REFRESH_TOKEN"),
    lastAt,
    lastName: get("LAST_NAME"),
    lastSize: Number(get("LAST_SIZE")) || 0,
    lastError: get("LAST_ERROR"),
  };
}

export async function setBackupValue(key: string, value: string, secret = false) {
  if (!value) {
    await db.toolSetting.deleteMany({ where: { tool: TOOL, key } });
    return;
  }
  const stored = secret ? sealSecret(value, serverSecret()) : value;
  await db.toolSetting.upsert({ where: { tool_key: { tool: TOOL, key } }, create: { tool: TOOL, key, value: stored, secret }, update: { value: stored, secret } });
}

export async function runBackup() {
  const c = await backupConfig();
  if (!c.clientId || !c.clientSecret || !c.refreshToken || !c.passphrase) {
    throw new AppError("BAD_REQUEST", "Chưa cài đặt xong: cần Client ID, Client secret, mật khẩu và kết nối Google Drive");
  }
  await rateLimit("backup:lock", 1, 60_000);
  try {
    // đăng nhập Google trước, hỏng thì khỏi xuất database
    const access = await accessToken({ id: c.clientId, secret: c.clientSecret }, c.refreshToken);
    const client = new Client(pgConfig(databaseUrl()));
    await client.connect();
    let file: Buffer;
    try {
      file = sealBackup(await exportDatabase(client), c.passphrase);
    } finally {
      await client.end();
    }
    const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).replace(/[-:]/g, "").replace(" ", "-");
    const name = `hub-${stamp}.hubbk`;
    await uploadBackup(access, name, file);
    await setBackupValue("LAST_AT", new Date().toISOString());
    await setBackupValue("LAST_NAME", name);
    await setBackupValue("LAST_SIZE", String(file.length));
    await setBackupValue("LAST_ERROR", "");
    return { name, size: file.length };
  } catch (e) {
    const message = e instanceof AppError ? e.message : "Lỗi hệ thống khi sao lưu (xem log máy chủ)";
    await setBackupValue("LAST_ERROR", `${new Date().toISOString()}|${message}`);
    throw e;
  }
}
