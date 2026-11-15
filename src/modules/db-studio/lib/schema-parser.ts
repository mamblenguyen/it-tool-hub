import type { ColumnDefinition, RelationDefinition, SchemaModel, TableDefinition } from "./types";

/* ═══════════════════════════════════════════════════════════════
   SQL DDL parser
   Understands hand-written DDL as well as real dumps:
   - mysqldump / `php artisan schema:dump` (MySQL): backticks, KEY/INDEX lines, ENGINE=…, enum(…)
   - pg_dump: schema-qualified names, `character varying`, PK/FK added via ALTER TABLE, CREATE TYPE … AS ENUM
   - SQLite `.schema`: quoted identifiers, inline CHECK (col IN (…))
   ═══════════════════════════════════════════════════════════════ */

/** Strip quotes / brackets and schema prefix: `public`."users" → users */
function ident(raw: string): string {
  const parts = raw.trim().split(".");
  return parts[parts.length - 1].replace(/[`"[\]]/g, "").trim();
}

function identList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => ident(s.replace(/\(\d+\)/, "").replace(/\s+(ASC|DESC)\b/i, "")))
    .filter(Boolean);
}

const IDENT = String.raw`(?:[\`"\[]?\w+[\`"\]]?\.)?[\`"\[]?\w+[\`"\]]?`;

function stripSqlComments(sql: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < sql.length) {
    const c = sql[i];
    if (quote) {
      out += c;
      if (c === quote) {
        if (sql[i + 1] === quote) {
          out += sql[i + 1];
          i += 2;
          continue;
        }
        quote = null;
      }
      i++;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") {
      quote = c;
      out += c;
      i++;
      continue;
    }
    if (c === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }
    if (c === "#" && (i === 0 || sql[i - 1] === "\n")) {
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** Index of the parenthesis closing the one at `open` (quote-aware), or -1 */
function matchParen(s: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitDefinitions(body: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let quote: string | null = null;
  for (const char of body) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === "'" || char === '"' || char === "`") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    if (char === "," && depth === 0 && !quote) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function quotedValues(s: string): string[] {
  return [...s.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
}

/** Column referenced by a CHECK used as an enum: col IN ('a','b') / (col)::text = ANY (ARRAY['a'::…]) */
function parseEnumCheck(expr: string): { column: string; values: string[] } | null {
  const m =
    /\(*\s*([`"[]?\w+[`"\]]?)\s*\)?(?:::\w+(?:\s+\w+)?)?\s+IN\s*\(/i.exec(expr) ??
    /\(*\s*([`"[]?\w+[`"\]]?)\s*\)?(?:::\w+(?:\s+\w+)?)?\s*=\s*ANY\s*\(/i.exec(expr);
  if (!m) return null;
  const values = quotedValues(expr);
  return values.length ? { column: ident(m[1]), values } : null;
}

/** Normalise multi-word / dialect types: character varying(255) → VARCHAR(255) */
function normaliseTypeText(rest: string): string {
  return rest
    .replace(/^character\s+varying\b/i, "VARCHAR")
    .replace(/^double\s+precision\b/i, "DOUBLE")
    .replace(/^timestamp(\s*\(\d+\))?\s+with\s+time\s+zone\b/i, "TIMESTAMPTZ")
    .replace(/^timestamp(\s*\(\d+\))?\s+without\s+time\s+zone\b/i, "TIMESTAMP$1")
    .replace(/^time(\s*\(\d+\))?\s+without\s+time\s+zone\b/i, "TIME$1");
}

export function parseSqlDdl(sql: string): SchemaModel {
  const tables: TableDefinition[] = [];
  const relations: RelationDefinition[] = [];
  const clean = stripSqlComments(sql);

  // Postgres enum types: CREATE TYPE public.order_status AS ENUM ('new', 'paid');
  const pgEnums = new Map<string, string[]>();
  for (const m of clean.matchAll(new RegExp(String.raw`CREATE\s+TYPE\s+(${IDENT})\s+AS\s+ENUM\s*\(([^)]*)\)`, "gi"))) {
    pgEnums.set(ident(m[1]).toLowerCase(), quotedValues(m[2]));
  }

  const fks: { table: string; sourceCol: string; targetTable: string; targetCol: string }[] = [];
  const headerRe = new RegExp(
    String.raw`CREATE\s+(?:(?:GLOBAL\s+|LOCAL\s+)?(?:TEMP|TEMPORARY|UNLOGGED)\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(${IDENT})\s*\(`,
    "gi"
  );
  let header: RegExpExecArray | null;

  while ((header = headerRe.exec(clean)) !== null) {
    const tableName = ident(header[1]);
    const open = header.index + header[0].length - 1;
    const close = matchParen(clean, open);
    if (close === -1) break;
    headerRe.lastIndex = close + 1;

    const columns: ColumnDefinition[] = [];
    const pks = new Set<string>();
    const uniques = new Set<string>();
    const checks: string[] = [];

    for (const def of splitDefinitions(clean.slice(open + 1, close))) {
      const body = def.replace(new RegExp(String.raw`^CONSTRAINT\s+${IDENT}\s+`, "i"), "");

      const pk = /^PRIMARY\s+KEY\s*(?:\w+\s*)?\(([^)]+)\)/i.exec(body);
      if (pk) {
        identList(pk[1]).forEach((c) => pks.add(c));
        continue;
      }
      const fk = new RegExp(
        String.raw`^FOREIGN\s+KEY\s*(?:${IDENT}\s*)?\(([^)]+)\)\s*REFERENCES\s+(${IDENT})\s*\(([^)]+)\)`,
        "i"
      ).exec(body);
      if (fk) {
        fks.push({ table: tableName, sourceCol: identList(fk[1])[0], targetTable: ident(fk[2]), targetCol: identList(fk[3])[0] });
        continue;
      }
      if (/^CHECK\b/i.test(body)) {
        checks.push(body);
        continue;
      }
      const uq = /^UNIQUE\s*(?:KEY|INDEX)?\s*(?:[`"[]?\w+[`"\]]?\s*)?\(([^)]+)\)/i.exec(body);
      if (uq) {
        const cols = identList(uq[1]);
        if (cols.length === 1) uniques.add(cols[0]);
        continue;
      }
      if (/^(KEY|INDEX|FULLTEXT|SPATIAL|EXCLUDE|LIKE|PERIOD|UNIQUE)\b/i.test(body)) continue;

      // Column: name type [constraints…]
      const colMatch = /^([`"[]?)(\w+)[`"\]]?\s+([\s\S]+)$/.exec(def);
      if (!colMatch) continue;
      const colName = colMatch[2];
      const typeMatch = /^((?:\w+\.)?\w+(?:\s*\([^)]*\))?(?:\s*\[\])?)([\s\S]*)$/.exec(normaliseTypeText(colMatch[3]));
      if (!typeMatch) continue;
      let colType = typeMatch[1].replace(/\s+/g, "");
      const rest = typeMatch[2] ?? "";

      let enumValues: string[] | undefined;
      if (/^(ENUM|SET)\s*\(/i.test(colType)) {
        enumValues = quotedValues(colType);
        colType = colType.slice(0, colType.indexOf("(")).toUpperCase();
      } else {
        const pgEnum = pgEnums.get(ident(colType).toLowerCase());
        if (pgEnum) {
          enumValues = pgEnum;
          colType = ident(colType);
        } else {
          colType = colType.toUpperCase();
        }
        const inlineCheck = /CHECK\s*\(([\s\S]*)\)/i.exec(rest);
        const parsed = inlineCheck ? parseEnumCheck(inlineCheck[1]) : null;
        if (parsed) enumValues = parsed.values;
      }

      const isPrimary = /PRIMARY\s+KEY/i.test(rest);
      if (isPrimary) pks.add(colName);
      const defaultMatch = /DEFAULT\s+('(?:[^']|'')*'|[^\s,]+(?:\([^)]*\))?)/i.exec(rest);
      const inlineFk = new RegExp(String.raw`REFERENCES\s+(${IDENT})\s*\(([^)]+)\)`, "i").exec(rest);
      if (inlineFk) {
        fks.push({ table: tableName, sourceCol: colName, targetTable: ident(inlineFk[1]), targetCol: identList(inlineFk[2])[0] });
      }

      columns.push({
        name: colName,
        type: colType,
        isPrimary,
        isNullable: !/NOT\s+NULL/i.test(rest) && !isPrimary,
        isUnique: /\bUNIQUE\b/i.test(rest) || isPrimary,
        defaultValue: defaultMatch?.[1],
        enumValues,
      });
    }

    for (const chk of checks) {
      const parsed = parseEnumCheck(chk);
      const col = parsed && columns.find((c) => c.name.toLowerCase() === parsed.column.toLowerCase());
      if (col && parsed) col.enumValues = parsed.values;
    }
    for (const col of columns) {
      if (pks.has(col.name)) {
        col.isPrimary = true;
        col.isNullable = false;
        col.isUnique = true;
      }
      if (uniques.has(col.name)) col.isUnique = true;
    }
    tables.push({ name: tableName, columns });
  }

  // ALTER TABLE … ADD [CONSTRAINT x] PRIMARY KEY / UNIQUE / FOREIGN KEY / CHECK (pg_dump style)
  const alterRe = new RegExp(
    String.raw`ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(${IDENT})\s+([\s\S]*?);`,
    "gi"
  );
  for (const m of clean.matchAll(alterRe)) {
    const table = tables.find((t) => t.name.toLowerCase() === ident(m[1]).toLowerCase());
    if (!table) continue;
    const action = m[2];
    const findCol = (name: string) => table.columns.find((c) => c.name.toLowerCase() === name.toLowerCase());

    const pk = /ADD\s+(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i.exec(action);
    if (pk) {
      for (const name of identList(pk[1])) {
        const col = findCol(name);
        if (col) Object.assign(col, { isPrimary: true, isNullable: false, isUnique: true });
      }
    }
    const uq = /ADD\s+(?:CONSTRAINT\s+\S+\s+)?UNIQUE\s*\(([^)]+)\)/i.exec(action);
    if (uq) {
      const cols = identList(uq[1]);
      const col = cols.length === 1 ? findCol(cols[0]) : undefined;
      if (col) col.isUnique = true;
    }
    const fkRe = new RegExp(String.raw`FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+(${IDENT})\s*\(([^)]+)\)`, "gi");
    for (const fk of action.matchAll(fkRe)) {
      fks.push({ table: table.name, sourceCol: identList(fk[1])[0], targetTable: ident(fk[2]), targetCol: identList(fk[3])[0] });
    }
    const chk = /ADD\s+(?:CONSTRAINT\s+\S+\s+)?CHECK\s*([\s\S]*)$/i.exec(action);
    const parsed = chk ? parseEnumCheck(chk[1]) : null;
    const col = parsed ? findCol(parsed.column) : undefined;
    if (col && parsed) col.enumValues = parsed.values;
  }

  // Link foreign keys
  const seen = new Set<string>();
  for (const fk of fks) {
    const table = tables.find((t) => t.name === fk.table);
    const col = table?.columns.find((c) => c.name.toLowerCase() === fk.sourceCol.toLowerCase());
    if (!table || !col) continue;
    const target = tables.find((t) => t.name.toLowerCase() === fk.targetTable.toLowerCase());
    const targetName = target?.name ?? fk.targetTable;
    col.isForeignKey = true;
    col.foreignTable = targetName;
    col.foreignColumn = fk.targetCol;
    const id = `${table.name}.${col.name}->${targetName}.${fk.targetCol}`;
    if (seen.has(id)) continue;
    seen.add(id);
    relations.push({
      id,
      sourceTable: table.name,
      sourceColumn: col.name,
      targetTable: targetName,
      targetColumn: fk.targetCol,
      cardinality: "1:N",
    });
  }

  return { tables, relations };
}

/** Guess whether a pasted schema is Prisma or SQL */
export function detectSchemaFormat(text: string): "sql" | "prisma" | "laravel" {
  if (/Schema::(?:connection\s*\([^)]*\)\s*->\s*)?(create|table)\s*\(/.test(text)) return "laravel";
  if (/^\s*(model|enum|datasource|generator)\s+\w+\s*\{/m.test(text)) return "prisma";
  return "sql";
}

export function parsePrismaSchema(prismaCode: string): SchemaModel {
  const tables: TableDefinition[] = [];
  const relations: RelationDefinition[] = [];

  // Collect enum blocks first so enum-typed fields are kept as columns (not mistaken for relations)
  const enums = new Map<string, string[]>();
  for (const m of prismaCode.matchAll(/enum\s+(\w+)\s*\{([\s\S]*?)\}/g)) {
    const values = m[2]
      .split("\n")
      .map((l) => l.replace(/\/\/.*$/, "").trim())
      .filter((l) => l && !l.startsWith("@@"))
      .map((l) => l.split(/\s+/)[0]);
    enums.set(m[1], values);
  }

  const modelRegex = /model\s+(\w+)\s*\{([\s\S]*?)\}/g;
  let match: RegExpExecArray | null;

  while ((match = modelRegex.exec(prismaCode)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const columns: ColumnDefinition[] = [];
    const lines = body.split("\n");

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("//") || line.startsWith("@@")) continue;

      // Match field: name type attributes
      const fieldMatch = /^(\w+)\s+([a-zA-Z0-9_]+)(\?)?(\[\])?(.*)$/.exec(line);
      if (!fieldMatch) continue;

      const colName = fieldMatch[1];
      const baseType = fieldMatch[2];
      const isOptional = !!fieldMatch[3];
      const isArray = !!fieldMatch[4];
      const rest = fieldMatch[5] || "";

      // Check if this is a relation field (e.g. user User @relation(...))
      const isRelationModel = !enums.has(baseType) && /^[A-Z]/.test(baseType) && !["String", "Int", "Boolean", "Float", "DateTime", "Json", "Bytes", "Decimal", "BigInt"].includes(baseType);
      if (isRelationModel) {
        // Relation field
        const relMatch = /@relation\((?:.*fields:\s*\[([^\]]+)\].*references:\s*\[([^\]]+)\])/.exec(rest);
        if (relMatch) {
          const fields = relMatch[1].split(",").map((s) => s.trim());
          const references = relMatch[2].split(",").map((s) => s.trim());
          if (fields.length && references.length) {
            relations.push({
              id: `${tableName}.${fields[0]}->${baseType}.${references[0]}`,
              sourceTable: tableName,
              sourceColumn: fields[0],
              targetTable: baseType,
              targetColumn: references[0],
              cardinality: isArray ? "1:N" : "1:1",
            });
          }
        }
        continue;
      }

      const isPrimary = /@id/.test(rest);
      const isUnique = /@unique/.test(rest) || isPrimary;
      let defaultValue: string | undefined;
      const defaultMatch = /@default\(([^)]+)\)/.exec(rest);
      if (defaultMatch) defaultValue = defaultMatch[1];

      columns.push({
        name: colName,
        type: baseType + (isArray ? "[]" : ""),
        isPrimary,
        isNullable: isOptional,
        isUnique,
        defaultValue,
        enumValues: enums.get(baseType),
      });
    }

    tables.push({ name: tableName, columns });
  }

  // Link relation metadata into foreign keys
  for (const rel of relations) {
    const table = tables.find((t) => t.name.toLowerCase() === rel.sourceTable.toLowerCase());
    if (table) {
      const col = table.columns.find((c) => c.name.toLowerCase() === rel.sourceColumn.toLowerCase());
      if (col) {
        col.isForeignKey = true;
        col.foreignTable = rel.targetTable;
        col.foreignColumn = rel.targetColumn;
      }
    }
  }

  return { tables, relations };
}

export const SAMPLE_SCHEMAS = {
  ecommerce: `-- Hệ thống Thương mại điện tử (E-Commerce)
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  phone VARCHAR(20),
  role VARCHAR(20) DEFAULT 'CUSTOMER',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  category_id INT REFERENCES categories(id),
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(240) UNIQUE NOT NULL,
  price DECIMAL(12, 2) NOT NULL,
  stock INT DEFAULT 0,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  total_amount DECIMAL(14, 2) NOT NULL,
  status VARCHAR(30) DEFAULT 'PENDING',
  shipping_address TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  order_id INT REFERENCES orders(id),
  product_id INT REFERENCES products(id),
  quantity INT DEFAULT 1,
  unit_price DECIMAL(12, 2) NOT NULL
);`,

  blog: `-- Hệ thống Blog & Diễn đàn cộng đồng
CREATE TABLE users (
  id INT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  avatar_url TEXT
);

CREATE TABLE posts (
  id INT PRIMARY KEY,
  author_id INT REFERENCES users(id),
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  content TEXT,
  view_count INT DEFAULT 0,
  published_at TIMESTAMP
);

CREATE TABLE comments (
  id INT PRIMARY KEY,
  post_id INT REFERENCES posts(id),
  user_id INT REFERENCES users(id),
  content TEXT NOT NULL,
  created_at TIMESTAMP
);

CREATE TABLE tags (
  id INT PRIMARY KEY,
  name VARCHAR(40) UNIQUE NOT NULL
);

CREATE TABLE post_tags (
  post_id INT REFERENCES posts(id),
  tag_id INT REFERENCES tags(id),
  PRIMARY KEY (post_id, tag_id)
);`,

  tasks: `-- Hệ thống Quản lý Công việc & Dự án (Tasks / Kanban)
CREATE TABLE workspaces (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  owner_id VARCHAR(36) NOT NULL
);

CREATE TABLE projects (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) REFERENCES workspaces(id),
  name VARCHAR(120) NOT NULL,
  description TEXT
);

CREATE TABLE tasks (
  id VARCHAR(36) PRIMARY KEY,
  project_id VARCHAR(36) REFERENCES projects(id),
  title VARCHAR(200) NOT NULL,
  status VARCHAR(30) DEFAULT 'TODO',
  priority VARCHAR(20) DEFAULT 'MEDIUM',
  due_date TIMESTAMP
);`,
};
