// Base64 with proper UTF-8 handling for Unicode and Vietnamese text
export function base64Encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64Decode(base64: string): string {
  const clean = base64.trim().replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

// URL encode / decode
export function urlEncode(text: string, encodeAll = false): string {
  if (encodeAll) {
    return Array.from(new TextEncoder().encode(text))
      .map((b) => "%" + b.toString(16).toUpperCase().padStart(2, "0"))
      .join("");
  }
  return encodeURIComponent(text);
}

export function urlDecode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch {
    throw new Error("Chuỗi URL encode không hợp lệ.");
  }
}

// Parse URL / Query parameters
export type QueryParamItem = { key: string; value: string };

export function parseQueryParams(input: string): QueryParamItem[] {
  let search = input.trim();
  if (search.includes("?")) {
    search = search.slice(search.indexOf("?") + 1);
  }
  if (search.startsWith("#")) {
    search = search.slice(1);
  }
  if (!search) return [];

  const items: QueryParamItem[] = [];
  const parts = search.split("&");
  for (const part of parts) {
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) {
      items.push({ key: urlDecode(part), value: "" });
    } else {
      items.push({
        key: urlDecode(part.slice(0, eq)),
        value: urlDecode(part.slice(eq + 1)),
      });
    }
  }
  return items;
}

export function buildQueryString(items: QueryParamItem[]): string {
  return items
    .filter((item) => item.key.trim())
    .map((item) => `${encodeURIComponent(item.key)}=${encodeURIComponent(item.value)}`)
    .join("&");
}

// HTML Entities encode / decode
export function htmlEncode(text: string): string {
  return text.replace(/[&<>"']/g, (m) => {
    switch (m) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      case "'": return "&#39;";
      default: return m;
    }
  });
}

export function htmlDecode(text: string): string {
  const map: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
  };
  return text
    .replace(/&(?:amp|lt|gt|quot|apos|#39);/g, (m) => map[m] ?? m)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// Case transformations
function words(text: string): string[] {
  return text
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z\d]+)/g, "$1 $2")
    .replace(/[\W_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function toCamelCase(text: string): string {
  const w = words(text);
  if (!w.length) return "";
  return w[0].toLowerCase() + w.slice(1).map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join("");
}

export function toPascalCase(text: string): string {
  return words(text).map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join("");
}

export function toSnakeCase(text: string): string {
  return words(text).map((s) => s.toLowerCase()).join("_");
}

export function toKebabCase(text: string): string {
  return words(text).map((s) => s.toLowerCase()).join("-");
}

export function toConstantCase(text: string): string {
  return words(text).map((s) => s.toUpperCase()).join("_");
}

export function toTitleCase(text: string): string {
  return words(text).map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join(" ");
}

export function toSentenceCase(text: string): string {
  const w = words(text).map((s) => s.toLowerCase()).join(" ");
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : "";
}
