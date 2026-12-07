import "server-only";
import { configString, getToolConfig } from "@/core/tool-settings";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { INTERNAL_WORKSPACE_ID } from "@/core/workspace";

const MAX_RESPONSE_BYTES = 256 * 1024;
const TIMEOUT_MS = 10_000;
const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
// Headers a caller may never set (hop-by-hop, routing or cookie-bearing).
const BLOCKED_HEADERS = new Set(["host", "connection", "content-length", "transfer-encoding", "cookie", "set-cookie", "proxy-authorization", "upgrade", "te", "x-forwarded-for", "x-forwarded-host"]);

export function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fe80") || v.startsWith("fc") || v.startsWith("fd")) return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    return mapped ? isPrivateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

export type TryItRequest = { server: string; method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body?: string; spaceId?: string };
export type TryItResponse = { status: number; statusText: string; headers: Record<string, string>; body: string; truncated: boolean; durationMs: number };

/**
 * Executes a request against an admin-trusted server only.
 *  - the server URL must exist in ApiServer with tryItEnabled
 *  - the resolved IP must be public, unless the host is listed in TRYIT_ALLOWED_HOSTS
 *  - redirects are never followed, response size and time are capped
 */
export async function runTryIt(req: TryItRequest): Promise<TryItResponse> {
  const method = req.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) throw new AppError("BAD_REQUEST", "HTTP method không hợp lệ");

  const trusted = await db.apiServer.findFirst({ where: { url: req.server, tryItEnabled: true, ...(req.spaceId ? { spaceId: req.spaceId } : {}) }, include: { space: { select: { workspaceId: true } } } });
  if (!trusted) throw new AppError("FORBIDDEN", "Server này không được phép thử API");

  const base = new URL(trusted.url);
  if (!["http:", "https:"].includes(base.protocol)) throw new AppError("BAD_REQUEST", "Giao thức không hỗ trợ");
  if (!req.path.startsWith("/") || req.path.startsWith("//") || req.path.includes("..") || /[\r\n\\]/.test(req.path)) {
    throw new AppError("BAD_REQUEST", "Path không hợp lệ");
  }

  const allowedHosts = configString(await getToolConfig("docs"), "TRYIT_ALLOWED_HOSTS").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  // The internal-network exception is for the platform owner only: a customer's server must be public.
  const hostAllowlisted = trusted.space.workspaceId === INTERNAL_WORKSPACE_ID && allowedHosts.includes(base.hostname.toLowerCase());
  const addrs = isIP(base.hostname) ? [{ address: base.hostname }] : await lookup(base.hostname, { all: true }).catch(() => []);
  if (!addrs.length) throw new AppError("BAD_REQUEST", "Không phân giải được tên miền");
  if (!hostAllowlisted && addrs.some((a) => isPrivateIp(a.address))) {
    throw new AppError("FORBIDDEN", "Địa chỉ nội bộ bị chặn (SSRF)");
  }

  const url = new URL(base.pathname.replace(/\/$/, "") + req.path, base.origin);
  for (const [k, v] of Object.entries(req.query)) url.searchParams.set(k, v);

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (!BLOCKED_HEADERS.has(k.toLowerCase()) && /^[\w-]+$/.test(k) && !/[\r\n]/.test(v)) headers.set(k, v);
  }

  const started = Date.now();
  const res = await fetch(url, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : req.body,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch((e: Error) => {
    throw new AppError("BAD_REQUEST", e.name === "TimeoutError" ? "Server không phản hồi kịp thời" : "Không kết nối được tới server");
  });

  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }

  const outHeaders: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    if (!/^(set-cookie|authorization)$/i.test(k)) outHeaders[k] = v;
  });
  return {
    status: res.status,
    statusText: res.statusText,
    headers: outHeaders,
    body: Buffer.concat(chunks).toString("utf8"),
    truncated,
    durationMs: Date.now() - started,
  };
}
