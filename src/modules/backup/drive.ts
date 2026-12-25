// Google Drive qua REST, quyền drive.file: chỉ thấy file do chính ứng dụng này tạo.
import "server-only";
import { AppError } from "@/core/errors";

export type OAuthClient = { id: string; secret: string };

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/files";
export const FOLDER_NAME = "it-tool-hub-backup";
export const KEEP_DAYS = 30;

export function authUrl(clientId: string, redirectUri: string, state: string) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function token(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(body), cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (!res.ok || !json.access_token) {
    if (json.error === "invalid_grant") throw new AppError("BAD_REQUEST", "Google đã hủy quyền truy cập. Hãy bấm kết nối lại.");
    if (json.error === "invalid_client") throw new AppError("BAD_REQUEST", "Client ID hoặc Client secret không đúng");
    throw new AppError("INTERNAL", `Google từ chối: ${json.error ?? res.status}`);
  }
  return { access: json.access_token, refresh: json.refresh_token ?? "" };
}

export const exchangeCode = (c: OAuthClient, code: string, redirectUri: string) =>
  token({ client_id: c.id, client_secret: c.secret, code, redirect_uri: redirectUri, grant_type: "authorization_code" });

export const accessToken = async (c: OAuthClient, refresh: string) =>
  (await token({ client_id: c.id, client_secret: c.secret, refresh_token: refresh, grant_type: "refresh_token" })).access;

async function call<T>(access: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store", headers: { ...init.headers, Authorization: `Bearer ${access}` } });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new AppError("INTERNAL", `Google Drive lỗi ${res.status}: ${json.error?.message?.slice(0, 200) ?? ""}`);
  return json;
}

type DriveFile = { id: string; name: string; createdTime: string };

async function list(access: string, q: string) {
  const params = new URLSearchParams({ q, fields: "files(id,name,createdTime)", pageSize: "1000" });
  return (await call<{ files: DriveFile[] }>(access, `${API}?${params}`)).files;
}

async function folderId(access: string) {
  const found = await list(access, `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  if (found[0]) return found[0].id;
  const made = await call<{ id: string }>(access, API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  return made.id;
}

/** Tải file lên, kiểm tra đúng kích thước, rồi bỏ vào thùng rác các bản cũ hơn KEEP_DAYS ngày. */
export async function uploadBackup(access: string, name: string, data: Buffer) {
  const parent = await folderId(access);
  const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, parents: [parent] }),
  });
  const location = start.headers.get("location");
  if (!start.ok || !location) throw new AppError("INTERNAL", `Google Drive không nhận file (${start.status})`);
  const done = await call<{ size?: string }>(access, location, { method: "PUT", body: new Uint8Array(data) });
  if (Number(done.size) !== data.length) throw new AppError("INTERNAL", "File trên Google Drive không đủ dung lượng");

  const limit = Date.now() - KEEP_DAYS * 86_400_000;
  for (const f of await list(access, `'${parent}' in parents and trashed = false`)) {
    if (!/^hub-.*\.hubbk$/.test(f.name) || Date.parse(f.createdTime) >= limit) continue;
    await call(access, `${API}/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
  }
}
