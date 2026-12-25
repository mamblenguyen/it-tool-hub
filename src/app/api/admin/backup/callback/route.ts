import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/core/audit";
import { requireSuperAdmin } from "@/core/auth/session";
import { logger } from "@/core/logger";
import { api } from "@/modules/blog/api";
import { exchangeCode } from "@/modules/backup/drive";
import { CALLBACK_PATH, STATE_COOKIE, requestOrigin } from "@/modules/backup/origin";
import { backupConfig, setBackupValue } from "@/modules/backup/service";

export const dynamic = "force-dynamic";

/** Google trả về đây: đổi mã lấy refresh token. */
export function GET(req: NextRequest) {
  return api(async () => {
    const me = await requireSuperAdmin();
    const origin = requestOrigin(req.headers);
    const q = req.nextUrl.searchParams;
    const back = (result: string) => {
      const res = NextResponse.redirect(`${origin}/admin/backup?${result}`);
      res.cookies.set(STATE_COOKIE, "", { path: "/api/admin/backup", maxAge: 0 });
      return res;
    };
    const state = req.cookies.get(STATE_COOKIE)?.value;
    if (!state || q.get("state") !== state) return back("error=state");
    const code = q.get("code");
    if (!code) return back("error=denied");
    try {
      const { clientId, clientSecret } = await backupConfig();
      const { refresh } = await exchangeCode({ id: clientId, secret: clientSecret }, code, origin + CALLBACK_PATH);
      if (!refresh) return back("error=token");
      await setBackupValue("REFRESH_TOKEN", refresh, true);
      await setBackupValue("LAST_ERROR", "");
      await audit(me.id, "tool.backup.connect", "ToolSetting", "backup");
      return back("connected=1");
    } catch (e) {
      logger.error("google drive connect failed", { error: e });
      return back("error=token");
    }
  });
}
