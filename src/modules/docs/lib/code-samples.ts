export type SampleParam = { location: "PATH" | "QUERY" | "HEADER" | "COOKIE"; name: string; required: boolean; example?: string | null; type?: string };

export type SampleInput = {
  method: string;
  path: string;
  baseUrl: string;
  authRequired?: boolean;
  params: SampleParam[];
  body?: unknown;
  contentType?: string | null;
};

export const SAMPLE_LANGUAGES = ["curl", "javascript", "php", "python"] as const;
export type SampleLanguage = (typeof SAMPLE_LANGUAGES)[number];

function placeholder(p: SampleParam): string {
  if (p.example) return p.example;
  if (p.type === "integer" || p.type === "number") return "1";
  if (p.type === "boolean") return "true";
  return `<${p.name}>`;
}

export function buildUrl(input: SampleInput): string {
  let path = input.path;
  for (const p of input.params.filter((x) => x.location === "PATH")) {
    path = path.replace(`{${p.name}}`, encodeURIComponent(placeholder(p)));
  }
  const query = input.params.filter((x) => x.location === "QUERY" && x.required);
  const qs = query.map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(placeholder(p))}`).join("&");
  return `${input.baseUrl.replace(/\/+$/, "")}${path}${qs ? `?${qs}` : ""}`;
}

function headersOf(input: SampleInput): Record<string, string> {
  const h: Record<string, string> = {};
  if (input.authRequired) h["Authorization"] = "Bearer $API_KEY";
  for (const p of input.params.filter((x) => x.location === "HEADER" && x.required)) h[p.name] = placeholder(p);
  if (input.body !== undefined) h["Content-Type"] = input.contentType || "application/json";
  return h;
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const js = (s: string) => JSON.stringify(s);

export function generateSample(lang: SampleLanguage, input: SampleInput): string {
  const url = buildUrl(input);
  const headers = headersOf(input);
  const hasBody = input.body !== undefined;
  const bodyJson = hasBody ? JSON.stringify(input.body, null, 2) : "";
  const method = input.method.toUpperCase();

  switch (lang) {
    case "curl": {
      const parts = [`curl -X ${method} ${q(url)}`];
      for (const [k, v] of Object.entries(headers)) parts.push(`  -H ${k === "Authorization" ? `"${k}: ${v}"` : q(`${k}: ${v}`)}`);
      if (hasBody) parts.push(`  -d ${q(JSON.stringify(input.body))}`);
      return parts.join(" \\\n");
    }
    case "javascript": {
      const hdr = Object.entries(headers)
        .map(([k, v]) => (k === "Authorization" ? `    ${js(k)}: \`Bearer \${process.env.API_KEY}\`` : `    ${js(k)}: ${js(v)}`))
        .join(",\n");
      return [
        `const response = await fetch(${js(url)}, {`,
        `  method: ${js(method)},`,
        Object.keys(headers).length ? `  headers: {\n${hdr},\n  },` : "",
        hasBody ? `  body: JSON.stringify(${bodyJson.split("\n").join("\n  ")}),` : "",
        `});`,
        `const data = await response.json();`,
        `console.log(data);`,
      ].filter(Boolean).join("\n");
    }
    case "php": {
      const hdr = Object.entries(headers)
        .map(([k, v]) => `    ${JSON.stringify(k + ": " + v).replace("$API_KEY", "\" . getenv('API_KEY') . \"")}`)
        .join(",\n");
      return [
        `<?php`,
        `$ch = curl_init(${js(url)});`,
        `curl_setopt_array($ch, [`,
        `    CURLOPT_CUSTOMREQUEST => ${js(method)},`,
        `    CURLOPT_RETURNTRANSFER => true,`,
        Object.keys(headers).length ? `    CURLOPT_HTTPHEADER => [\n${hdr},\n    ],` : "",
        hasBody ? `    CURLOPT_POSTFIELDS => json_encode(${phpArray(input.body)}),` : "",
        `]);`,
        `$response = curl_exec($ch);`,
        `curl_close($ch);`,
        `echo $response;`,
      ].filter(Boolean).join("\n");
    }
    case "python": {
      const hdr = Object.entries(headers)
        .map(([k, v]) => (k === "Authorization" ? `        ${js(k)}: f"Bearer {os.environ['API_KEY']}"` : `        ${js(k)}: ${js(v)}`))
        .join(",\n");
      return [
        `import os`,
        `import requests`,
        ``,
        `response = requests.request(`,
        `    ${js(method)},`,
        `    ${js(url)},`,
        Object.keys(headers).length ? `    headers={\n${hdr},\n    },` : "",
        hasBody ? `    json=${pyValue(input.body, 1)},` : "",
        `)`,
        `print(response.json())`,
      ].filter((l) => l !== "").join("\n").replace("print(", "\nprint(");
    }
  }
}

function pyValue(v: unknown, depth: number): string {
  const pad = "    ".repeat(depth + 1);
  const end = "    ".repeat(depth);
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => pad + pyValue(x, depth + 1)).join(",\n")},\n${end}]` : "[]";
  const entries = Object.entries(v as Record<string, unknown>);
  return entries.length ? `{\n${entries.map(([k, x]) => `${pad}${JSON.stringify(k)}: ${pyValue(x, depth + 1)}`).join(",\n")},\n${end}}` : "{}";
}

function phpArray(v: unknown, depth = 1): string {
  const pad = "    ".repeat(depth + 1);
  const end = "    ".repeat(depth);
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => pad + phpArray(x, depth + 1)).join(",\n")},\n${end}]` : "[]";
  const entries = Object.entries(v as Record<string, unknown>);
  return entries.length ? `[\n${entries.map(([k, x]) => `${pad}'${k.replace(/'/g, "\\'")}' => ${phpArray(x, depth + 1)}`).join(",\n")},\n${end}]` : "[]";
}

/** Builds an example value from a JSON schema when no explicit example exists. */
export function exampleFromSchema(schema: unknown, depth = 0): unknown {
  if (!schema || typeof schema !== "object" || depth > 6) return null;
  const s = schema as Record<string, unknown>;
  if (s.example !== undefined) return s.example;
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  const allOf = s.allOf as unknown[] | undefined;
  if (allOf) return Object.assign({}, ...allOf.map((x) => exampleFromSchema(x, depth + 1)));
  const alt = (s.oneOf ?? s.anyOf) as unknown[] | undefined;
  if (alt?.length) return exampleFromSchema(alt[0], depth + 1);
  switch (s.type) {
    case "object": {
      const props = (s.properties ?? {}) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(props).map(([k, v]) => [k, exampleFromSchema(v, depth + 1)]));
    }
    case "array":
      return [exampleFromSchema(s.items, depth + 1)];
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return true;
    case "string":
      return s.format === "date-time" ? "2026-01-01T00:00:00Z" : s.format === "date" ? "2026-01-01" : "string";
    default:
      return s.properties ? exampleFromSchema({ ...s, type: "object" }, depth) : null;
  }
}
