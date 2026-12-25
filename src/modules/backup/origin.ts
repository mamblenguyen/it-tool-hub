/** Địa chỉ người dùng đang mở (sau proxy của Vercel / Caddy), để tạo URI chuyển hướng cho Google. */
export function requestOrigin(headers: Headers): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000";
  const proto = headers.get("x-forwarded-proto")?.split(",")[0] ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export const CALLBACK_PATH = "/api/admin/backup/callback";
export const STATE_COOKIE = "hub_backup_state";
