/**
 * Flattens a JSON value into [name, value] pairs using PHP/Laravel bracket syntax
 * ({a: {b: 1}, c: [1, 2]} → a[b]=1, c[0]=1, c[1]=2). Booleans become 1/0 because Laravel's `boolean` rule rejects "true"/"false".
 */
export function toFormPairs(value: unknown, prefix = ""): [string, string][] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((v, i) => toFormPairs(v, `${prefix}[${i}]`));
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => toFormPairs(v, prefix ? `${prefix}[${k}]` : k));
  return prefix ? [[prefix, typeof value === "boolean" ? (value ? "1" : "0") : String(value)]] : [];
}

export function encodeUrlencoded(pairs: [string, string][]): string {
  return pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}

export function encodeMultipart(pairs: [string, string][], boundary: string): string {
  const esc = (s: string) => s.replace(/"/g, "%22").replace(/[\r\n]/g, " ");
  return pairs.map(([k, v]) => `--${boundary}\r\nContent-Disposition: form-data; name="${esc(k)}"\r\n\r\n${v}\r\n`).join("") + `--${boundary}--\r\n`;
}
