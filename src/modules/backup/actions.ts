"use server";

import { revalidatePath } from "next/cache";
import { run, str } from "@/core/actions/_util";
import { audit } from "@/core/audit";
import { requireSuperAdmin } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { backupConfig, runBackup, setBackupValue } from "./service";

const refresh = () => revalidatePath("/admin/backup");

/** Ô bí mật để trống = giữ giá trị đang lưu. */
export async function saveBackupSettings(fd: FormData): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    const clientId = str(fd, "clientId").trim();
    const clientSecret = str(fd, "clientSecret").trim();
    const passphrase = str(fd, "passphrase");
    const fields: Record<string, string> = {};
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) fields.clientId = "Client ID kết thúc bằng .apps.googleusercontent.com";
    if (passphrase && (passphrase.length < 12 || passphrase.length > 200)) fields.passphrase = "Từ 12 đến 200 ký tự";
    if (passphrase && passphrase !== str(fd, "passphrase2")) fields.passphrase2 = "Hai lần nhập không giống nhau";
    if (Object.keys(fields).length) throw new AppError("VALIDATION", "Kiểm tra lại thông tin", fields);

    const current = await backupConfig();
    // đổi Client ID thì token cũ không còn dùng được
    if (current.clientId && current.clientId !== clientId) await setBackupValue("REFRESH_TOKEN", "");
    await setBackupValue("CLIENT_ID", clientId);
    if (clientSecret) await setBackupValue("CLIENT_SECRET", clientSecret, true);
    if (passphrase) await setBackupValue("PASSPHRASE", passphrase, true);
    await audit(me.id, "tool.backup.settings", "ToolSetting", "backup");
    refresh();
  });
}

export async function backupNow(): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    try {
      const { name } = await runBackup();
      await audit(me.id, "tool.backup.run", "ToolSetting", "backup", { name });
    } finally {
      refresh();
    }
  });
}

export async function disconnectDrive(): Promise<ActionResult<void>> {
  return run(async () => {
    const me = await requireSuperAdmin();
    await setBackupValue("REFRESH_TOKEN", "");
    await setBackupValue("LAST_ERROR", "");
    await audit(me.id, "tool.backup.disconnect", "ToolSetting", "backup");
    refresh();
  });
}
