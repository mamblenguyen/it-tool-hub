import type { SchemaModel, SqlDialect } from "./types";

export function toPrismaSchema(model: SchemaModel): string {
  const lines: string[] = [
    `datasource db {`,
    `  provider = "postgresql"`,
    `  url      = env("DATABASE_URL")`,
    `}`,
    ``,
    `generator client {`,
    `  provider = "prisma-client-js"`,
    `}`,
    ``,
  ];

  for (const table of model.tables) {
    // Model name in PascalCase
    const modelName = toPascal(table.name);
    lines.push(`model ${modelName} {`);

    for (const col of table.columns) {
      const fieldName = col.name;
      const prismaType = mapToPrismaType(col.type);
      const opt = col.isNullable && !col.isPrimary ? "?" : "";
      const attributes: string[] = [];

      if (col.isPrimary) attributes.push("@id");
      if (col.isPrimary && (col.type.includes("SERIAL") || col.type.includes("AUTO"))) {
        attributes.push("@default(autoincrement())");
      }
      if (col.isUnique && !col.isPrimary) attributes.push("@unique");
      if (col.defaultValue) {
        if (/CURRENT_TIMESTAMP|now\(\)/i.test(col.defaultValue)) {
          attributes.push("@default(now())");
        } else if (/uuid/i.test(col.defaultValue)) {
          attributes.push("@default(uuid())");
        } else if (/^(true|false|[0-9]+)$/i.test(col.defaultValue)) {
          attributes.push(`@default(${col.defaultValue})`);
        } else {
          attributes.push(`@default("${col.defaultValue.replace(/['"]/g, "")}")`);
        }
      }

      const attrStr = attributes.length ? ` ${attributes.join(" ")}` : "";
      lines.push(`  ${fieldName.padEnd(16)} ${prismaType}${opt}${attrStr}`);
    }

    // Add relations
    const relatedFks = model.relations.filter((r) => r.sourceTable.toLowerCase() === table.name.toLowerCase());
    for (const rel of relatedFks) {
      const targetModel = toPascal(rel.targetTable);
      const relField = rel.sourceColumn.replace(/_id$/i, "") || targetModel.toLowerCase();
      lines.push(`  ${relField.padEnd(16)} ${targetModel} @relation(fields: [${rel.sourceColumn}], references: [${rel.targetColumn}])`);
    }

    lines.push(`}\n`);
  }

  return lines.join("\n").trim();
}

export function toSqlDdl(model: SchemaModel, dialect: SqlDialect = "postgres"): string {
  const lines: string[] = [];

  for (const table of model.tables) {
    lines.push(`CREATE TABLE ${table.name} (`);
    const colLines: string[] = [];

    for (const col of table.columns) {
      const colType = mapSqlType(col.type, dialect);
      const parts = [`  ${col.name.padEnd(16)} ${colType}`];

      if (col.isPrimary) {
        if (dialect === "sqlite" && col.type.includes("INT")) {
          parts.push("PRIMARY KEY AUTOINCREMENT");
        } else {
          parts.push("PRIMARY KEY");
        }
      }
      if (!col.isNullable && !col.isPrimary) parts.push("NOT NULL");
      if (col.isUnique && !col.isPrimary) parts.push("UNIQUE");
      if (col.defaultValue) parts.push(`DEFAULT ${col.defaultValue}`);

      if (col.isForeignKey && col.foreignTable && col.foreignColumn) {
        parts.push(`REFERENCES ${col.foreignTable}(${col.foreignColumn})`);
      }

      colLines.push(parts.join(" "));
    }

    lines.push(colLines.join(",\n"));
    lines.push(`);\n`);
  }

  return lines.join("\n").trim();
}

export function toTypeScriptTypes(model: SchemaModel): string {
  const lines: string[] = [];

  for (const table of model.tables) {
    const typeName = toPascal(table.name);
    lines.push(`export interface ${typeName} {`);

    for (const col of table.columns) {
      const tsType = mapToTsType(col.type);
      const opt = col.isNullable ? "?" : "";
      lines.push(`  ${col.name}${opt}: ${tsType};`);
    }

    lines.push(`}\n`);
  }

  return lines.join("\n").trim();
}

export function toZodSchemas(model: SchemaModel): string {
  const lines: string[] = [`import { z } from "zod";\n`];

  for (const table of model.tables) {
    const schemaName = `${toPascal(table.name)}Schema`;
    lines.push(`export const ${schemaName} = z.object({`);

    for (const col of table.columns) {
      let zodType = mapToZodType(col.type);
      if (col.isNullable) zodType += ".nullable()";
      lines.push(`  ${col.name}: ${zodType},`);
    }

    lines.push(`});\nexport type ${toPascal(table.name)} = z.infer<typeof ${schemaName}>;\n`);
  }

  return lines.join("\n").trim();
}

// Helpers
function toPascal(s: string): string {
  return s
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^[a-z]/, (c) => c.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, "");
}

function mapToPrismaType(raw: string): string {
  const t = raw.toUpperCase();
  if (t.includes("SERIAL") || t.includes("INT")) return "Int";
  if (t.includes("FLOAT") || t.includes("DOUBLE") || t.includes("DECIMAL") || t.includes("NUMERIC")) return "Float";
  if (t.includes("BOOL")) return "Boolean";
  if (t.includes("DATE") || t.includes("TIME")) return "DateTime";
  if (t.includes("JSON")) return "Json";
  return "String";
}

function mapToTsType(raw: string): string {
  const t = raw.toUpperCase();
  if (t.includes("INT") || t.includes("SERIAL") || t.includes("FLOAT") || t.includes("DOUBLE") || t.includes("DECIMAL") || t.includes("NUMERIC")) {
    return "number";
  }
  if (t.includes("BOOL")) return "boolean";
  if (t.includes("DATE") || t.includes("TIME")) return "Date | string";
  if (t.includes("JSON")) return "Record<string, unknown>";
  return "string";
}

function mapToZodType(raw: string): string {
  const t = raw.toUpperCase();
  if (t.includes("INT") || t.includes("SERIAL") || t.includes("FLOAT") || t.includes("DOUBLE") || t.includes("DECIMAL") || t.includes("NUMERIC")) {
    return "z.number()";
  }
  if (t.includes("BOOL")) return "z.boolean()";
  if (t.includes("DATE") || t.includes("TIME")) return "z.coerce.date()";
  if (t.includes("JSON")) return "z.record(z.unknown())";
  return "z.string()";
}

function mapSqlType(raw: string, dialect: SqlDialect): string {
  const t = raw.toUpperCase();
  if (dialect === "sqlite") {
    if (t.includes("INT") || t.includes("SERIAL")) return "INTEGER";
    if (t.includes("FLOAT") || t.includes("DECIMAL")) return "REAL";
    if (t.includes("BLOB") || t.includes("BYTE")) return "BLOB";
    return "TEXT";
  }
  if (dialect === "mysql") {
    if (t.includes("SERIAL")) return "INT AUTO_INCREMENT";
    if (t.includes("BOOLEAN")) return "TINYINT(1)";
    if (t.includes("TIMESTAMP")) return "DATETIME";
    return raw;
  }
  // Postgres
  return raw;
}
