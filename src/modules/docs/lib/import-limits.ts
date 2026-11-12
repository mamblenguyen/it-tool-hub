/**
 * Limits of the OpenAPI import, configurable per deployment (.env locally, Project Settings → Environment
 * Variables on Vercel):
 *
 *   OPENAPI_MAX_MB         size of ONE file after decompression (default 20, allowed 1–100)
 *   OPENAPI_MAX_ENDPOINTS  endpoints in ONE file (default 5000, allowed 100–20000)
 *
 * The browser gzips each file before sending it (import-form.tsx), so the upload stays far below the
 * ~4.5MB request limit of Vercel even for files of 20MB or more. That transport cap is UPLOAD_MAX_BYTES.
 */

const num = (raw: string | undefined, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, min), max) : fallback;
};

/** Size of one file once decompressed. */
export function maxImportBytes(): number {
  return Math.round(num(process.env.OPENAPI_MAX_MB, 20, 1, 100) * 1024 * 1024);
}

export function maxImportEndpoints(): number {
  return Math.round(num(process.env.OPENAPI_MAX_ENDPOINTS, 5000, 100, 20000));
}

/** What actually travels in the request (compressed). Must stay below serverActions.bodySizeLimit (next.config.ts). */
export const UPLOAD_MAX_BYTES = 4.4 * 1024 * 1024;

export function formatMb(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)}MB`;
}
