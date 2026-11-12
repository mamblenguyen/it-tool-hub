const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/** Returns the URL if it is relative or uses a safe protocol, otherwise null. */
export function safeUrl(href: string | undefined | null): string | null {
  if (!href) return null;
  const v = href.trim();
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  if (v.startsWith("#")) return v;
  try {
    const u = new URL(v);
    return SAFE_PROTOCOLS.has(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}
