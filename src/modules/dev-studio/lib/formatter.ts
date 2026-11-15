import * as yamlModule from "js-yaml";
import type { IndentSize, JsonStats } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const yaml: any = (yamlModule as any).default ?? yamlModule;

function indentStr(size: IndentSize): string {
  if (size === "tab") return "\t";
  return " ".repeat(Number(size) || 2);
}

// JSON Formatting & Minifying
export function formatJson(raw: string, indent: IndentSize = "2", sortKeys = false): { output: string; stats?: JsonStats; error?: string } {
  try {
    let parsed = JSON.parse(raw);
    if (sortKeys) {
      parsed = sortJsonObject(parsed);
    }
    const space = indent === "tab" ? "\t" : Number(indent) || 2;
    const output = JSON.stringify(parsed, null, space);
    return {
      output,
      stats: computeJsonStats(parsed, output),
    };
  } catch (e) {
    return {
      output: raw,
      error: e instanceof Error ? e.message : "Cú pháp JSON không hợp lệ.",
    };
  }
}

export function minifyJson(raw: string): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    return { output: JSON.stringify(parsed) };
  } catch (e) {
    return { output: raw, error: e instanceof Error ? e.message : "Cú pháp JSON không hợp lệ." };
  }
}

function sortJsonObject(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(sortJsonObject);
  }
  if (obj !== null && typeof obj === "object") {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(obj as Record<string, unknown>).sort();
    for (const key of keys) {
      sorted[key] = sortJsonObject((obj as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return obj;
}

export function computeJsonStats(obj: unknown, text: string): JsonStats {
  let keyCount = 0;
  let arrayCount = 0;
  let objectCount = 0;
  let maxDepth = 0;

  function traverse(current: unknown, currentDepth: number) {
    if (currentDepth > maxDepth) maxDepth = currentDepth;
    if (Array.isArray(current)) {
      arrayCount++;
      for (const item of current) {
        traverse(item, currentDepth + 1);
      }
    } else if (current !== null && typeof current === "object") {
      objectCount++;
      const entries = Object.entries(current as Record<string, unknown>);
      keyCount += entries.length;
      for (const [, val] of entries) {
        traverse(val, currentDepth + 1);
      }
    }
  }

  traverse(obj, 1);

  return {
    bytes: new TextEncoder().encode(text).length,
    lines: text.split("\n").length,
    characters: text.length,
    depth: maxDepth,
    keyCount,
    arrayCount,
    objectCount,
  };
}

// JSON <-> YAML
export function jsonToYaml(jsonStr: string, indent: IndentSize = "2"): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(jsonStr);
    const space = indent === "tab" ? 2 : Number(indent) || 2;
    return { output: yaml.dump(parsed, { indent: space, lineWidth: -1 }) };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "Không thể chuyển JSON sang YAML." };
  }
}

export function yamlToJson(yamlStr: string, indent: IndentSize = "2"): { output: string; error?: string } {
  try {
    const parsed = yaml.load(yamlStr);
    const space = indent === "tab" ? "\t" : Number(indent) || 2;
    return { output: JSON.stringify(parsed, null, space) };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "Cú pháp YAML không hợp lệ." };
  }
}

// JSON to TypeScript Interfaces
export function jsonToTypescript(jsonStr: string, rootName = "Root"): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(jsonStr);
    const interfaces = new Map<string, string>();

    function capitalize(s: string) {
      return s.charAt(0).toUpperCase() + s.slice(1);
    }

    function getType(val: unknown, name: string): string {
      if (val === null) return "null | any";
      if (Array.isArray(val)) {
        if (!val.length) return "any[]";
        const innerType = getType(val[0], `${name}Item`);
        return `${innerType}[]`;
      }
      if (typeof val === "object") {
        const interfaceName = capitalize(name);
        generateInterface(val as Record<string, unknown>, interfaceName);
        return interfaceName;
      }
      return typeof val;
    }

    function generateInterface(obj: Record<string, unknown>, interfaceName: string) {
      if (interfaces.has(interfaceName)) return;
      const lines: string[] = [`export interface ${interfaceName} {`];
      for (const [key, val] of Object.entries(obj)) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
        const typeStr = getType(val, `${interfaceName}_${capitalize(key)}`);
        lines.push(`  ${safeKey}: ${typeStr};`);
      }
      lines.push("}");
      interfaces.set(interfaceName, lines.join("\n"));
    }

    if (Array.isArray(parsed)) {
      if (parsed.length && typeof parsed[0] === "object" && parsed[0] !== null) {
        generateInterface(parsed[0] as Record<string, unknown>, rootName);
        return { output: Array.from(interfaces.values()).join("\n\n") + `\n\nexport type ${rootName}List = ${rootName}[];` };
      }
      return { output: `export type ${rootName} = ${getType(parsed, rootName)};` };
    } else if (typeof parsed === "object" && parsed !== null) {
      generateInterface(parsed as Record<string, unknown>, rootName);
      return { output: Array.from(interfaces.values()).join("\n\n") };
    }
    return { output: `export type ${rootName} = ${typeof parsed};` };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "JSON không hợp lệ." };
  }
}

// JSON to Go Structs
export function jsonToGo(jsonStr: string, rootName = "Root"): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(jsonStr);
    const structs = new Map<string, string>();

    function toPascal(s: string) {
      return s
        .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
        .replace(/^[a-z]/, (c) => c.toUpperCase())
        .replace(/[^a-zA-Z0-9]/g, "");
    }

    function getGoType(val: unknown, name: string): string {
      if (val === null) return "interface{}";
      if (Array.isArray(val)) {
        if (!val.length) return "[]interface{}";
        return `[]${getGoType(val[0], name + "Item")}`;
      }
      if (typeof val === "object") {
        const structName = toPascal(name);
        generateStruct(val as Record<string, unknown>, structName);
        return structName;
      }
      if (typeof val === "number") {
        return Number.isInteger(val) ? "int" : "float64";
      }
      if (typeof val === "boolean") return "bool";
      return "string";
    }

    function generateStruct(obj: Record<string, unknown>, structName: string) {
      if (structs.has(structName)) return;
      const lines: string[] = [`type ${structName} struct {`];
      for (const [key, val] of Object.entries(obj)) {
        const fieldName = toPascal(key) || "Field";
        const typeStr = getGoType(val, `${structName}_${fieldName}`);
        lines.push(`\t${fieldName}\t${typeStr}\t\`json:"${key}"\``);
      }
      lines.push("}");
      structs.set(structName, lines.join("\n"));
    }

    if (Array.isArray(parsed)) {
      if (parsed.length && typeof parsed[0] === "object" && parsed[0] !== null) {
        generateStruct(parsed[0] as Record<string, unknown>, rootName);
        return { output: Array.from(structs.values()).join("\n\n") };
      }
      return { output: `type ${rootName} []${getGoType(parsed[0], rootName)}` };
    } else if (typeof parsed === "object" && parsed !== null) {
      generateStruct(parsed as Record<string, unknown>, rootName);
      return { output: Array.from(structs.values()).join("\n\n") };
    }
    return { output: `type ${rootName} ${getGoType(parsed, rootName)}` };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "JSON không hợp lệ." };
  }
}

// XML Formatter
export function formatXml(xmlStr: string, indentSize: IndentSize = "2"): { output: string; error?: string } {
  try {
    const pad = indentStr(indentSize);
    let formatted = "";
    let indent = 0;
    const clean = xmlStr.replace(/>\s*</g, "><").trim();
    const parts = clean.split(/(<[^>]+>)/g).filter(Boolean);

    for (const part of parts) {
      if (part.startsWith("</")) {
        indent = Math.max(0, indent - 1);
        formatted += "\n" + pad.repeat(indent) + part;
      } else if (part.startsWith("<") && part.endsWith("/>")) {
        formatted += "\n" + pad.repeat(indent) + part;
      } else if (part.startsWith("<") && !part.startsWith("<?") && !part.startsWith("<!")) {
        formatted += (formatted ? "\n" : "") + pad.repeat(indent) + part;
        indent++;
      } else if (part.startsWith("<?") || part.startsWith("<!")) {
        formatted += (formatted ? "\n" : "") + pad.repeat(indent) + part;
      } else {
        // Text node
        formatted += part;
      }
    }
    return { output: formatted.trim() };
  } catch (e) {
    return { output: xmlStr, error: e instanceof Error ? e.message : "XML không hợp lệ." };
  }
}

// SQL Formatter (Fast & deterministic pure JS SQL prettifier)
export function formatSql(sql: string, uppercaseKeywords = true): string {
  const KEYWORDS = [
    "SELECT", "FROM", "WHERE", "JOIN", "LEFT JOIN", "RIGHT JOIN", "INNER JOIN", "OUTER JOIN", "CROSS JOIN",
    "ON", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "OFFSET", "INSERT INTO", "VALUES", "UPDATE", "SET",
    "DELETE FROM", "UNION", "UNION ALL", "CREATE TABLE", "ALTER TABLE", "DROP TABLE", "WITH", "AS",
    "AND", "OR", "IN", "IS NULL", "IS NOT NULL", "BETWEEN", "LIKE", "ILIKE", "EXISTS", "NOT EXISTS",
    "CASE", "WHEN", "THEN", "ELSE", "END", "DISTINCT", "AS", "ASC", "DESC"
  ];

  let text = sql.trim().replace(/\s+/g, " ");

  // Format main clauses onto new lines
  const MAIN_CLAUSES = [
    "SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "LIMIT", "OFFSET",
    "LEFT JOIN", "RIGHT JOIN", "INNER JOIN", "OUTER JOIN", "CROSS JOIN", "JOIN",
    "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE FROM", "UNION ALL", "UNION"
  ];

  for (const clause of MAIN_CLAUSES) {
    const re = new RegExp(`\\b${clause}\\b`, "gi");
    text = text.replace(re, (m) => `\n${uppercaseKeywords ? m.toUpperCase() : m.toLowerCase()} `);
  }

  // Handle AND / OR indentation
  text = text.replace(/\b(AND|OR)\b/gi, (m) => `\n  ${uppercaseKeywords ? m.toUpperCase() : m.toLowerCase()} `);

  // Capitalize remaining keywords if required
  if (uppercaseKeywords) {
    for (const kw of KEYWORDS) {
      const re = new RegExp(`\\b${kw}\\b`, "gi");
      text = text.replace(re, kw);
    }
  }

  // Clean lines
  return text
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== ""))
    .join("\n")
    .trim();
}
