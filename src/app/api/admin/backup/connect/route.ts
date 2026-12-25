import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/core/auth/session";
import { api } from "@/modules/blog/api";
import { authUrl } from "@/modules/backup/drive";
import { CALLBACK_PATH, STATE_COOKIE, requestOrigin } from "@/modules/backup/origin";
import { backupConfig } from "@/modules/backup/service";

export const dynamic = "force-dynamic";

/** Chuyển sang Google để cấp quyền Drive. */
export function GET(req: Request) {
  return api(async () => {
    await requireSuperAdmin();
    const origin = requestOrigin(req.headers);
    const { clientId, clientSecret } = await backupConfig();
    if (!clientId || !clientSecret) return NextResponse.redirect(`${origin}/admin/backup?error=config`);
    const state = randomBytes(24).toString("base64url");
    const res = NextResponse.redirect(authUrl(clientId, origin + CALLBACK_PATH, state));
    res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/api/admin/backup", maxAge: 600 });
    return res;
  });
}
