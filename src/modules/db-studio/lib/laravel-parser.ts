import type { ColumnDefinition, RelationDefinition, SchemaModel } from "./types";

/* ═══════════════════════════════════════════════════════════════
   Laravel migration parser
   Reads `database/migrations/*.php` directly — no database, no `php artisan migrate`.
   Only the `up()` method is evaluated; Schema::create / table / rename / drop are
   applied in file order, so later migrations (add / change / drop column) are reflected.
   ═══════════════════════════════════════════════════════════════ */

type PhpValue = string | number | boolean | null | PhpValue[] | { cls: string };

type Call = { name: string; args: PhpValue[] };

type TableState = { name: string; columns: ColumnDefinition[] };

/* ─── Text helpers ─── */
function stripPhpComments(src: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < src.length) {
    const c = src[i];
    if (quote) {
      out += c;
      if (c === "\\") {
        out += src[i + 1] ?? "";
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      out += c;
      i++;
      continue;
    }
    if ((c === "/" && src[i + 1] === "/") || (c === "#" && src[i + 1] !== "[")) {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** Index of the bracket closing the one at `open` ((), [], {}), quote-aware */
function matchBracket(s: string, open: number): number {
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const openCh = s[open];
  const closeCh = pairs[openCh];
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Split on a separator at nesting depth 0 (outside quotes / brackets) */
function splitTopLevel(s: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      cur += c;
      if (c === "\\") {
        cur += s[i + 1] ?? "";
        i++;
      } else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    if (c === sep && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseValue(raw: string): PhpValue {
  const v = raw.trim().replace(/^\w+\s*:\s*(?!:)/, ""); // named argument  `length: 100`
  if (/^'(.*)'$/s.test(v)) return v.slice(1, -1).replace(/\\'/g, "'");
  if (/^"(.*)"$/s.test(v)) return v.slice(1, -1).replace(/\\"/g, '"');
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^true$/i.test(v)) return true;
  if (/^false$/i.test(v)) return false;
  if (/^null$/i.test(v)) return null;
  if (v.startsWith("[") && v.endsWith("]")) return splitTopLevel(v.slice(1, -1), ",").map((x) => parseValue(x.replace(/^.*=>/, "")));
  if (/^array\s*\(/i.test(v) && v.endsWith(")")) return splitTopLevel(v.slice(v.indexOf("(") + 1, -1), ",").map((x) => parseValue(x.replace(/^.*=>/, "")));
  const cls = /^\\?([\w\\]+)::class$/.exec(v);
  if (cls) return { cls: cls[1].split("\\").pop()! };
  // Enum cases like Status::cases() / DB::raw('…') — keep raw text
  return v;
}

const str = (v: PhpValue | undefined): string | undefined => (typeof v === "string" ? v : undefined);
const num = (v: PhpValue | undefined): number | undefined => (typeof v === "number" ? v : undefined);
const strList = (v: PhpValue | undefined): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : [];

/** `$table->string('x')->nullable()` → [{name:'string', args:['x']}, {name:'nullable', args:[]}] */
function parseChain(stmt: string): Call[] | null {
  const head = /^\$\w+/.exec(stmt);
  if (!head) return null;
  const calls: Call[] = [];
  let i = head[0].length;
  while (i < stmt.length) {
    const m = /^\s*->\s*(\w+)\s*\(/.exec(stmt.slice(i));
    if (!m) break;
    const open = i + m[0].length - 1;
    const close = matchBracket(stmt, open);
    if (close === -1) break;
    calls.push({ name: m[1], args: splitTopLevel(stmt.slice(open + 1, close), ",").map(parseValue) });
    i = close + 1;
  }
  return calls.length ? calls : null;
}

/* ─── Naming (Laravel conventions) ─── */
function snake(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

const IRREGULAR: Record<string, string> = { person: "people", child: "children", man: "men", woman: "women", mouse: "mice" };

export function pluralize(word: string): string {
  const parts = word.split("_");
  const last = parts.pop()!;
  let plural: string;
  if (IRREGULAR[last]) plural = IRREGULAR[last];
  else if (/[^aeiou]y$/.test(last)) plural = last.slice(0, -1) + "ies";
  else if (/(s|x|z|ch|sh)$/.test(last)) plural = last + "es";
  else plural = last + "s";
  return [...parts, plural].join("_");
}

/* ─── Column builders ─── */
function col(name: string, type: string, extra: Partial<ColumnDefinition> = {}): ColumnDefinition {
  return { name, type, isPrimary: false, isNullable: false, isUnique: false, ...extra };
}

const INT_TYPES: Record<string, string> = {
  integer: "INT", unsignedInteger: "INT", bigInteger: "BIGINT", unsignedBigInteger: "BIGINT",
  smallInteger: "SMALLINT", unsignedSmallInteger: "SMALLINT", tinyInteger: "TINYINT", unsignedTinyInteger: "TINYINT",
  mediumInteger: "MEDIUMINT", unsignedMediumInteger: "MEDIUMINT",
};
const INCREMENTS: Record<string, string> = {
  increments: "INT", bigIncrements: "BIGINT", smallIncrements: "SMALLINT", tinyIncrements: "TINYINT", mediumIncrements: "MEDIUMINT",
};
const SIMPLE_TYPES: Record<string, string> = {
  text: "TEXT", tinyText: "TINYTEXT", mediumText: "MEDIUMTEXT", longText: "LONGTEXT",
  boolean: "BOOLEAN", date: "DATE", dateTime: "DATETIME", dateTimeTz: "DATETIME", time: "TIME", timeTz: "TIME",
  timestamp: "TIMESTAMP", timestampTz: "TIMESTAMP", year: "YEAR", json: "JSON", jsonb: "JSONB",
  binary: "BLOB", uuid: "UUID", ulid: "CHAR(26)", ipAddress: "VARCHAR(45)", macAddress: "VARCHAR(17)",
  float: "FLOAT", double: "DOUBLE", geometry: "GEOMETRY", point: "POINT", polygon: "POLYGON", vector: "VECTOR",
};

/** Columns produced by the first call of a `$table->…` chain (empty when it is not a column) */
function columnsFromCall(call: Call): { columns: ColumnDefinition[]; fk?: { table?: string; column: string } } {
  const [a0, a1, a2] = call.args;
  const name = str(a0);
  const n = call.name;

  if (n === "id") return { columns: [col(name ?? "id", "BIGINT", { isPrimary: true, isUnique: true, defaultValue: "autoincrement()" })] };
  if (INCREMENTS[n] && name) return { columns: [col(name, INCREMENTS[n], { isPrimary: true, isUnique: true, defaultValue: "autoincrement()" })] };
  if (n === "string" && name) return { columns: [col(name, `VARCHAR(${num(a1) ?? 255})`)] };
  if (n === "char" && name) return { columns: [col(name, `CHAR(${num(a1) ?? 255})`)] };
  if ((n === "decimal" || n === "unsignedDecimal") && name) return { columns: [col(name, `DECIMAL(${num(a1) ?? 8},${num(a2) ?? 2})`)] };
  if (INT_TYPES[n] && name) return { columns: [col(name, INT_TYPES[n])] };
  if ((n === "enum" || n === "set") && name) return { columns: [col(name, n.toUpperCase(), { enumValues: strList(a1) })] };
  if (SIMPLE_TYPES[n] && name) return { columns: [col(name, SIMPLE_TYPES[n])] };

  // Foreign keys
  if (n === "foreignId" && name) return { columns: [col(name, "BIGINT")], fk: { column: name } };
  if (n === "foreignUuid" && name) return { columns: [col(name, "UUID")], fk: { column: name } };
  if (n === "foreignUlid" && name) return { columns: [col(name, "CHAR(26)")], fk: { column: name } };
  if (n === "foreignIdFor" && a0 && typeof a0 === "object" && !Array.isArray(a0)) {
    const model = snake(a0.cls);
    const column = str(a1) ?? `${model}_id`;
    return { columns: [col(column, "BIGINT")], fk: { table: pluralize(model), column } };
  }

  // Multi-column helpers
  if (n === "timestamps" || n === "timestampsTz" || n === "nullableTimestamps") {
    return {
      columns: [
        col("created_at", "TIMESTAMP", { isNullable: true }),
        col("updated_at", "TIMESTAMP", { isNullable: true }),
      ],
    };
  }
  if (n === "softDeletes" || n === "softDeletesTz") return { columns: [col(name ?? "deleted_at", "TIMESTAMP", { isNullable: true })] };
  if (n === "rememberToken") return { columns: [col("remember_token", "VARCHAR(100)", { isNullable: true })] };
  if (/^(nullable)?(Uuid|Ulid)?Morphs$/i.test(n) && name) {
    const idType = /uuid/i.test(n) ? "UUID" : /ulid/i.test(n) ? "CHAR(26)" : "BIGINT";
    const isNullable = n.startsWith("nullable");
    return {
      columns: [col(`${name}_type`, "VARCHAR(255)", { isNullable }), col(`${name}_id`, idType, { isNullable })],
    };
  }

  return { columns: [] };
}

/* ─── Schema operations ─── */
function applyBlueprint(table: TableState, body: string) {
  const findCol = (name: string) => table.columns.find((c) => c.name === name);

  for (const stmt of splitTopLevel(body, ";")) {
    const calls = parseChain(stmt);
    if (!calls) continue;
    const [first, ...mods] = calls;
    const a0 = first.args[0];

    /* Table-level operations */
    switch (first.name) {
      case "primary":
        for (const c of strList(a0)) {
          const target = findCol(c);
          if (target) Object.assign(target, { isPrimary: true, isNullable: false, isUnique: true });
        }
        continue;
      case "unique": {
        const cols = strList(a0);
        if (cols.length === 1) {
          const target = findCol(cols[0]);
          if (target) target.isUnique = true;
        }
        continue;
      }
      case "foreign": {
        const column = strList(a0)[0];
        const refs = mods.find((m) => m.name === "references");
        const on = mods.find((m) => m.name === "on");
        const target = column ? findCol(column) : undefined;
        if (target && on) {
          target.isForeignKey = true;
          target.foreignTable = str(on.args[0]);
          target.foreignColumn = strList(refs?.args[0])[0] ?? "id";
        }
        continue;
      }
      case "dropColumn":
      case "dropColumns": {
        const names = new Set(first.args.flatMap((a) => strList(a)));
        table.columns = table.columns.filter((c) => !names.has(c.name));
        continue;
      }
      case "renameColumn": {
        const target = str(a0) ? findCol(str(a0)!) : undefined;
        const to = str(first.args[1]);
        if (target && to) target.name = to;
        continue;
      }
      case "dropForeign": {
        // dropForeign(['user_id']) or dropForeign('posts_user_id_foreign')
        const cols = Array.isArray(a0)
          ? strList(a0)
          : str(a0)
            ? [str(a0)!.replace(new RegExp(`^${table.name}_`), "").replace(/_foreign$/, "")]
            : [];
        for (const c of cols) {
          const target = findCol(c);
          if (target) Object.assign(target, { isForeignKey: false, foreignTable: undefined, foreignColumn: undefined });
        }
        continue;
      }
      case "dropTimestamps":
      case "dropTimestampsTz":
        table.columns = table.columns.filter((c) => c.name !== "created_at" && c.name !== "updated_at");
        continue;
      case "dropSoftDeletes":
      case "dropSoftDeletesTz":
        table.columns = table.columns.filter((c) => c.name !== (str(a0) ?? "deleted_at"));
        continue;
      case "dropRememberToken":
        table.columns = table.columns.filter((c) => c.name !== "remember_token");
        continue;
      case "dropMorphs": {
        const base = str(a0);
        table.columns = table.columns.filter((c) => c.name !== `${base}_id` && c.name !== `${base}_type`);
        continue;
      }
    }

    /* Column definitions */
    const { columns, fk } = columnsFromCall(first);
    if (!columns.length) continue;
    const isChange = mods.some((m) => m.name === "change");

    for (const c of columns) {
      for (const m of mods) {
        switch (m.name) {
          case "nullable":
            c.isNullable = m.args[0] !== false;
            break;
          case "unique":
            c.isUnique = true;
            break;
          case "primary":
            Object.assign(c, { isPrimary: true, isUnique: true, isNullable: false });
            break;
          case "autoIncrement":
            Object.assign(c, { isPrimary: true, isUnique: true, defaultValue: "autoincrement()" });
            break;
          case "default":
            c.defaultValue = m.args[0] === null ? "NULL" : typeof m.args[0] === "object" ? undefined : String(m.args[0]);
            break;
          case "useCurrent":
            c.defaultValue = "now()";
            break;
          case "constrained": {
            if (!fk) break;
            const targetTable = str(m.args[0]) ?? fk.table ?? pluralize(fk.column.replace(/_id$/, ""));
            Object.assign(c, { isForeignKey: true, foreignTable: targetTable, foreignColumn: str(m.args[1]) ?? "id" });
            break;
          }
          case "references":
            Object.assign(c, { isForeignKey: true, foreignColumn: strList(m.args[0])[0] ?? "id" });
            break;
          case "on":
            Object.assign(c, { isForeignKey: true, foreignTable: str(m.args[0]), foreignColumn: c.foreignColumn ?? "id" });
            break;
        }
      }
      // foreignIdFor() is constrained implicitly only when ->constrained() is called; keep the hint anyway
      if (fk?.table && !c.isForeignKey && first.name === "foreignIdFor") {
        Object.assign(c, { isForeignKey: true, foreignTable: fk.table, foreignColumn: "id" });
      }

      const existing = table.columns.findIndex((x) => x.name === c.name);
      if (existing >= 0 && isChange) table.columns[existing] = { ...table.columns[existing], ...c };
      else if (existing >= 0) table.columns[existing] = c;
      else table.columns.push(c);
    }
  }
}

/** Body of `function up()` — falls back to the whole text for pasted snippets */
function upBodies(src: string): string[] {
  const bodies: string[] = [];
  const re = /function\s+up\s*\([^)]*\)\s*(?::\s*\w+\s*)?\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const open = m.index + m[0].length - 1;
    const close = matchBracket(src, open);
    if (close === -1) break;
    bodies.push(src.slice(open + 1, close));
    re.lastIndex = close + 1;
  }
  return bodies.length ? bodies : [src];
}

export function parseLaravelMigrations(source: string): SchemaModel {
  const src = stripPhpComments(source);
  const tables = new Map<string, TableState>();

  const opRe =
    /Schema::(?:connection\s*\([^)]*\)\s*->\s*)?(create|table|rename|drop|dropIfExists|dropColumns)\s*\(/g;

  for (const body of upBodies(src)) {
    let m: RegExpExecArray | null;
    opRe.lastIndex = 0;
    while ((m = opRe.exec(body)) !== null) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(body, open);
      if (close === -1) break;
      const inner = body.slice(open + 1, close);
      opRe.lastIndex = close + 1;
      const firstComma = splitTopLevel(inner, ",");
      const tableName = str(parseValue(firstComma[0] ?? ""));
      if (!tableName) continue;

      switch (m[1]) {
        case "create":
        case "table": {
          let table = tables.get(tableName);
          if (!table) {
            table = { name: tableName, columns: [] };
            tables.set(tableName, table);
          }
          const brace = inner.indexOf("{");
          if (brace === -1) break;
          const end = matchBracket(inner, brace);
          applyBlueprint(table, inner.slice(brace + 1, end === -1 ? undefined : end));
          break;
        }
        case "rename": {
          const to = str(parseValue(firstComma[1] ?? ""));
          const table = tables.get(tableName);
          if (table && to) {
            // Rebuild the map so the renamed table keeps its position
            const entries = [...tables.entries()].map(([k, v]) => (k === tableName ? ([to, v] as const) : ([k, v] as const)));
            tables.clear();
            for (const [k, v] of entries) tables.set(k, v);
            table.name = to;
            for (const t of tables.values()) {
              for (const c of t.columns) if (c.foreignTable === tableName) c.foreignTable = to;
            }
          }
          break;
        }
        case "drop":
        case "dropIfExists":
          tables.delete(tableName);
          break;
        case "dropColumns": {
          const table = tables.get(tableName);
          const names = new Set(strList(parseValue(firstComma[1] ?? "")));
          if (table) table.columns = table.columns.filter((c) => !names.has(c.name));
          break;
        }
      }
    }
  }

  const relations: RelationDefinition[] = [];
  for (const t of tables.values()) {
    for (const c of t.columns) {
      if (!c.isForeignKey || !c.foreignTable) continue;
      relations.push({
        id: `${t.name}.${c.name}->${c.foreignTable}.${c.foreignColumn ?? "id"}`,
        sourceTable: t.name,
        sourceColumn: c.name,
        targetTable: c.foreignTable,
        targetColumn: c.foreignColumn ?? "id",
        cardinality: c.isUnique ? "1:1" : "1:N",
      });
    }
  }

  return {
    tables: [...tables.values()].map((t) => ({ name: t.name, columns: t.columns })),
    relations,
  };
}
