import type { RelationDefinition, SchemaModel, TableDefinition } from "./types";

export type PositionedTable = TableDefinition & {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TablePositionMap = Record<string, { x: number; y: number }>;

export function computeErdLayout(
  model: SchemaModel,
  customPositions: TablePositionMap = {},
  canvasWidth = 1200
): PositionedTable[] {
  const TABLE_WIDTH = 240;
  const HEADER_HEIGHT = 42;
  const ROW_HEIGHT = 26;
  const GAP_X = 80;
  const GAP_Y = 60;
  const PADDING = 40;

  const cols = Math.max(1, Math.min(4, Math.floor((canvasWidth - PADDING * 2) / (TABLE_WIDTH + GAP_X))));
  const positioned: PositionedTable[] = [];

  model.tables.forEach((table, index) => {
    const tableHeight = HEADER_HEIGHT + table.columns.length * ROW_HEIGHT + 14;
    const colIndex = index % cols;
    const rowIndex = Math.floor(index / cols);

    const defaultX = PADDING + colIndex * (TABLE_WIDTH + GAP_X);
    const defaultY = PADDING + rowIndex * (280 + GAP_Y);

    const custom = customPositions[table.name];
    positioned.push({
      ...table,
      x: custom ? custom.x : defaultX,
      y: custom ? custom.y : defaultY,
      width: TABLE_WIDTH,
      height: tableHeight,
    });
  });

  return positioned;
}

export type ConnectionCurve = {
  id: string;
  sourceTable: string;
  targetTable: string;
  sourceColumn: string;
  targetColumn: string;
  path: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
};

export function computeConnections(
  relations: RelationDefinition[],
  tables: PositionedTable[],
  geometry: { headerHeight?: number; rowHeight?: number } = {}
): ConnectionCurve[] {
  const tableMap = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
  const ROW_HEIGHT = geometry.rowHeight ?? 26;
  const HEADER_HEIGHT = geometry.headerHeight ?? 42;
  const curves: ConnectionCurve[] = [];

  for (const rel of relations) {
    const src = tableMap.get(rel.sourceTable.toLowerCase());
    const tgt = tableMap.get(rel.targetTable.toLowerCase());
    if (!src || !tgt) continue;

    // Calculate source Y based on column index
    const srcColIndex = src.columns.findIndex((c) => c.name.toLowerCase() === rel.sourceColumn.toLowerCase());
    const tgtColIndex = tgt.columns.findIndex((c) => c.name.toLowerCase() === rel.targetColumn.toLowerCase());

    const srcY = src.y + HEADER_HEIGHT + (srcColIndex >= 0 ? srcColIndex * ROW_HEIGHT + ROW_HEIGHT / 2 : 20);
    const tgtY = tgt.y + HEADER_HEIGHT + (tgtColIndex >= 0 ? tgtColIndex * ROW_HEIGHT + ROW_HEIGHT / 2 : 20);

    // Pick left or right edge based on horizontal layout
    let startX: number;
    let endX: number;
    let cp1x: number;
    let cp2x: number;

    if (src.x + src.width < tgt.x) {
      startX = src.x + src.width;
      endX = tgt.x;
      const dx = Math.abs(endX - startX) * 0.5 + 40;
      cp1x = startX + dx;
      cp2x = endX - dx;
    } else if (tgt.x + tgt.width < src.x) {
      startX = src.x;
      endX = tgt.x + tgt.width;
      const dx = Math.abs(endX - startX) * 0.5 + 40;
      cp1x = startX - dx;
      cp2x = endX + dx;
    } else {
      // Overlapping horizontally (incl. self-relations): loop out on the right side
      startX = src.x + src.width;
      endX = tgt.x + tgt.width;
      const out = Math.max(startX, endX) + 60 + Math.min(80, Math.abs(tgtY - srcY) * 0.1);
      cp1x = out;
      cp2x = out;
    }
    const cp1y = srcY;
    const cp2y = tgtY;

    const path = `M ${startX} ${srcY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${endX} ${tgtY}`;

    curves.push({
      id: rel.id,
      sourceTable: rel.sourceTable,
      targetTable: rel.targetTable,
      sourceColumn: rel.sourceColumn,
      targetColumn: rel.targetColumn,
      path,
      startX,
      startY: srcY,
      endX,
      endY: tgtY,
    });
  }

  return curves;
}

export function toMermaidErd(model: SchemaModel): string {
  const lines: string[] = ["erDiagram"];

  for (const rel of model.relations) {
    const card = rel.cardinality === "1:1" ? "||--||" : "}o--||";
    lines.push(`    ${rel.sourceTable} ${card} ${rel.targetTable} : "${rel.sourceColumn}"`);
  }

  for (const table of model.tables) {
    lines.push(`    ${table.name} {`);
    for (const col of table.columns) {
      const type = col.type.replace(/[^a-zA-Z0-9]/g, "_") || "string";
      const key = col.isPrimary ? "PK" : col.isForeignKey ? "FK" : "";
      lines.push(`        ${type} ${col.name} ${key}`);
    }
    lines.push("    }");
  }

  return lines.join("\n");
}
