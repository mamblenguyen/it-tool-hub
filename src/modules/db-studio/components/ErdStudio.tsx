"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Copy, Download, FileText, Maximize2, Move, Network, RefreshCw, Search, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DbStudioPage } from "./DbStudioPage";
import { computeConnections, computeErdLayout, toMermaidErd, type TablePositionMap } from "../lib/erd-layout";
import { parsePrismaSchema, parseSqlDdl, SAMPLE_SCHEMAS } from "../lib/schema-parser";

export function ErdStudio() {
  const [schemaText, setSchemaText] = useState(SAMPLE_SCHEMAS.ecommerce);
  const [schemaFormat, setSchemaFormat] = useState<"sql" | "prisma">("sql");
  const [positions, setPositions] = useState<TablePositionMap>({});
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingTable, setDraggingTable] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoveredRel, setHoveredRel] = useState<string | null>(null);
  const [searchTable, setSearchTable] = useState("");
  const [copiedMermaid, setCopiedMermaid] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const rawId = useId();

  // Parse model
  const model = useMemo(() => {
    try {
      if (schemaFormat === "prisma") return parsePrismaSchema(schemaText);
      return parseSqlDdl(schemaText);
    } catch {
      return { tables: [], relations: [] };
    }
  }, [schemaText, schemaFormat]);

  // Layout tables
  const tables = useMemo(() => {
    return computeErdLayout(model, positions, 1300);
  }, [model, positions]);

  // Layout connections
  const connections = useMemo(() => {
    return computeConnections(model.relations, tables);
  }, [model.relations, tables]);

  // Canvas bounds
  const canvasWidth = Math.max(1400, ...tables.map((t) => t.x + t.width + 120));
  const canvasHeight = Math.max(900, ...tables.map((t) => t.y + t.height + 120));

  // Table drag handlers
  const handlePointerDown = (e: React.PointerEvent, tableName: string) => {
    e.stopPropagation();
    const table = tables.find((t) => t.name === tableName);
    if (!table) return;
    setDraggingTable(tableName);
    setDragOffset({
      x: e.clientX / zoom - table.x,
      y: e.clientY / zoom - table.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingTable) return;
    const newX = Math.max(10, Math.round(e.clientX / zoom - dragOffset.x));
    const newY = Math.max(10, Math.round(e.clientY / zoom - dragOffset.y));
    setPositions((prev) => ({
      ...prev,
      [draggingTable]: { x: newX, y: newY },
    }));
  };

  const handlePointerUp = () => {
    setDraggingTable(null);
  };

  const loadPreset = (key: keyof typeof SAMPLE_SCHEMAS) => {
    setSchemaFormat("sql");
    setSchemaText(SAMPLE_SCHEMAS[key]);
    setPositions({});
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const copyMermaid = async () => {
    const code = toMermaidErd(model);
    await navigator.clipboard.writeText(code);
    setCopiedMermaid(true);
    setTimeout(() => setCopiedMermaid(false), 2000);
  };

  const downloadSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "erd-diagram.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DbStudioPage
      title="Sơ đồ quan hệ thực thể (ERD Diagram)"
      description="Trực quan hoá cấu trúc bảng cơ sở dữ liệu, khóa chính (PK), khóa ngoại (FK) và liên kết quan hệ 1:1, 1:N trực tiếp từ SQL DDL hoặc Prisma Schema."
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={() => setShowEditor(!showEditor)}
          >
            <FileText className="size-3.5" />
            {showEditor ? "Ẩn mã nguồn Schema" : "Sửa mã nguồn Schema"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={copyMermaid}
          >
            <Copy className="size-3.5" />
            {copiedMermaid ? "Đã chép Mermaid" : "Sao chép Mermaid"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={downloadSvg}
          >
            <Download className="size-3.5" />
            Xuất SVG
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Schema Editor Drawer / Box */}
        {showEditor && (
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">Định dạng mã nguồn:</span>
                <Select
                  value={schemaFormat}
                  onChange={(e) => setSchemaFormat(e.target.value as typeof schemaFormat)}
                  className="h-7 text-xs font-medium"
                >
                  <option value="sql">SQL DDL (CREATE TABLE)</option>
                  <option value="prisma">Prisma Schema (schema.prisma)</option>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground mr-1">Tải mẫu:</span>
                <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => loadPreset("ecommerce")}>
                  E-Commerce
                </Button>
                <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => loadPreset("blog")}>
                  Blog &amp; Diễn đàn
                </Button>
                <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => loadPreset("tasks")}>
                  Quản lý Công việc
                </Button>
              </div>
            </div>

            <Textarea
              value={schemaText}
              onChange={(e) => setSchemaText(e.target.value)}
              placeholder="Dán câu lệnh CREATE TABLE hoặc schema.prisma vào đây..."
              className="font-mono text-xs leading-relaxed min-h-[160px] resize-y"
              spellCheck={false}
            />
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-2.5 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="size-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Tìm bảng..."
                value={searchTable}
                onChange={(e) => setSearchTable(e.target.value)}
                className="h-8 pl-8 text-xs w-48 font-mono"
              />
            </div>
            <Badge tone="green">{tables.length} bảng</Badge>
            <Badge tone="purple">{connections.length} quan hệ</Badge>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setZoom(Math.max(0.4, zoom - 0.1))} title="Thu nhỏ">
              <ZoomOut className="size-3.5" />
            </Button>
            <span className="text-xs font-mono font-medium text-muted-foreground px-1">{Math.round(zoom * 100)}%</span>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setZoom(Math.min(2.0, zoom + 0.1))} title="Phóng to">
              <ZoomIn className="size-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => { setZoom(1); setPositions({}); }} title="Đặt lại vị trí">
              <RefreshCw className="size-3.5" /> Reset
            </Button>
          </div>
        </div>

        {/* SVG Canvas Container */}
        <div
          className="relative overflow-hidden rounded-xl border bg-slate-950 p-0 shadow-inner select-none cursor-grab active:cursor-grabbing"
          style={{ height: "640px" }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          {/* Subtle background grid pattern */}
          <div
            className="absolute inset-0 pointer-events-none opacity-20"
            style={{
              backgroundImage: `radial-gradient(#34d399 1px, transparent 1px)`,
              backgroundSize: "24px 24px",
            }}
          />

          <svg
            ref={svgRef}
            width={canvasWidth * zoom}
            height={canvasHeight * zoom}
            viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
            className="overflow-visible"
          >
            <defs>
              <marker
                id="erd-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
              </marker>
              <filter id="erd-table-shadow" x="-5%" y="-5%" width="110%" height="115%">
                <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000" flood-opacity="0.5" />
              </filter>
            </defs>

            {/* Connection Curves */}
            {connections.map((conn) => {
              const isHovered = hoveredRel === conn.id;
              return (
                <g key={conn.id}>
                  <path
                    d={conn.path}
                    fill="none"
                    stroke={isHovered ? "#10b981" : "#059669"}
                    strokeWidth={isHovered ? 3 : 1.75}
                    strokeDasharray={isHovered ? "none" : "4 2"}
                    opacity={isHovered ? 1 : 0.75}
                    markerEnd="url(#erd-arrow)"
                    className="transition-all cursor-pointer"
                    onMouseEnter={() => setHoveredRel(conn.id)}
                    onMouseLeave={() => setHoveredRel(null)}
                  />
                  <circle cx={conn.startX} cy={conn.startY} r={isHovered ? 4.5 : 3} fill="#34d399" />
                </g>
              );
            })}

            {/* Tables */}
            {tables.map((table) => {
              const isMatched = !searchTable || table.name.toLowerCase().includes(searchTable.toLowerCase());
              return (
                <g
                  key={table.name}
                  transform={`translate(${table.x}, ${table.y})`}
                  filter="url(#erd-table-shadow)"
                  className="cursor-move"
                  onPointerDown={(e) => handlePointerDown(e, table.name)}
                  opacity={isMatched ? 1 : 0.3}
                >
                  {/* Table Card Container */}
                  <rect
                    width={table.width}
                    height={table.height}
                    rx="8"
                    fill="#0f172a"
                    stroke={isMatched && searchTable ? "#10b981" : "#1e293b"}
                    strokeWidth={isMatched && searchTable ? "2.5" : "1"}
                  />

                  {/* Header */}
                  <rect width={table.width} height="36" rx="8" fill="#1e293b" />
                  <rect y="28" width={table.width} height="8" fill="#1e293b" />
                  <text
                    x="14"
                    y="22"
                    fill="#f8fafc"
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                    fontSize="13"
                    fontWeight="700"
                  >
                    {table.name}
                  </text>
                  <text
                    x={table.width - 14}
                    y="22"
                    textAnchor="end"
                    fill="#64748b"
                    fontFamily="monospace"
                    fontSize="10"
                  >
                    {table.columns.length} cols
                  </text>

                  {/* Columns */}
                  {table.columns.map((col, ci) => {
                    const rowY = 36 + ci * 26;
                    return (
                      <g key={col.name}>
                        <rect
                          y={rowY}
                          width={table.width}
                          height="26"
                          fill={ci % 2 === 0 ? "transparent" : "#0b1329"}
                          opacity="0.6"
                        />

                        {/* PK / FK Badges */}
                        {col.isPrimary && (
                          <text
                            x="12"
                            y={rowY + 17}
                            fill="#f59e0b"
                            fontFamily="monospace"
                            fontSize="9"
                            fontWeight="800"
                          >
                            PK
                          </text>
                        )}
                        {!col.isPrimary && col.isForeignKey && (
                          <text
                            x="12"
                            y={rowY + 17}
                            fill="#34d399"
                            fontFamily="monospace"
                            fontSize="9"
                            fontWeight="800"
                          >
                            FK
                          </text>
                        )}

                        {/* Column Name */}
                        <text
                          x={col.isPrimary || col.isForeignKey ? "34" : "14"}
                          y={rowY + 17}
                          fill={col.isPrimary ? "#38bdf8" : "#e2e8f0"}
                          fontFamily="monospace"
                          fontSize="11"
                          fontWeight={col.isPrimary ? "700" : "400"}
                        >
                          {col.name}
                        </text>

                        {/* Column Type */}
                        <text
                          x={table.width - 12}
                          y={rowY + 17}
                          textAnchor="end"
                          fill="#64748b"
                          fontFamily="monospace"
                          fontSize="10"
                        >
                          {col.type}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </DbStudioPage>
  );
}
