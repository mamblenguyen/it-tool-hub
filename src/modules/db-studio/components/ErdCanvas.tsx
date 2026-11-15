"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Eye,
  EyeOff,
  Filter,
  Focus,
  LayoutGrid,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { computeConnections, type PositionedTable, type TablePositionMap } from "../lib/erd-layout";
import type { SchemaModel, TableDefinition } from "../lib/types";

/* ─── Geometry ─── */
const TABLE_WIDTH = 250;
const HEADER_HEIGHT = 36;
const ROW_HEIGHT = 26;
const BOTTOM_PAD = 8;
const GAP_X = 110;
const GAP_Y = 70;
const PADDING = 40;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2;

const tableHeight = (t: TableDefinition) => HEADER_HEIGHT + t.columns.length * ROW_HEIGHT + BOTTOM_PAD;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type View = { x: number; y: number; k: number };
type DragState =
  | { type: "pan"; startX: number; startY: number; origin: View; moved: boolean }
  | { type: "table"; name: string; startX: number; startY: number; origin: { x: number; y: number }; moved: boolean };

/**
 * Default grid layout. Tables are ordered by a BFS over relations (starting from the most
 * connected table of each component) so related tables tend to land next to each other.
 */
function defaultLayout(model: SchemaModel): TablePositionMap {
  const names = model.tables.map((t) => t.name);
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const adj = new Map<string, Set<string>>(names.map((n) => [n, new Set()]));
  for (const r of model.relations) {
    const a = lower.get(r.sourceTable.toLowerCase());
    const b = lower.get(r.targetTable.toLowerCase());
    if (!a || !b || a === b) continue;
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  }
  const byDegree = [...names].sort((a, b) => adj.get(b)!.size - adj.get(a)!.size);
  const seen = new Set<string>();
  const order: string[] = [];
  for (const root of byDegree) {
    if (seen.has(root)) continue;
    const queue = [root];
    seen.add(root);
    while (queue.length) {
      const cur = queue.shift()!;
      order.push(cur);
      const next = [...adj.get(cur)!].filter((n) => !seen.has(n)).sort((a, b) => adj.get(b)!.size - adj.get(a)!.size);
      for (const n of next) {
        seen.add(n);
        queue.push(n);
      }
    }
  }

  const tableMap = new Map(model.tables.map((t) => [t.name, t]));
  const cols = clamp(Math.ceil(Math.sqrt(order.length * 1.4)), 1, 6);
  const positions: TablePositionMap = {};
  let y = PADDING;
  for (let row = 0; row * cols < order.length; row++) {
    const slice = order.slice(row * cols, row * cols + cols);
    slice.forEach((name, ci) => {
      positions[name] = { x: PADDING + ci * (TABLE_WIDTH + GAP_X), y };
    });
    y += Math.max(...slice.map((n) => tableHeight(tableMap.get(n)!))) + GAP_Y;
  }
  return positions;
}

export function ErdCanvas({ model }: { model: SchemaModel }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const signature = useMemo(() => model.tables.map((t) => t.name).join("|"), [model.tables]);
  const baseLayout = useMemo(() => defaultLayout(model), [model]);

  // Manual positions are kept per table-set signature, so editing columns keeps the layout
  const [overrides, setOverrides] = useState<{ sig: string; map: TablePositionMap }>({ sig: "", map: {} });
  const manual = useMemo<TablePositionMap>(
    () => (overrides.sig === signature ? overrides.map : {}),
    [overrides, signature]
  );

  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyNeighbors, setOnlyNeighbors] = useState(false);
  const [hoveredTable, setHoveredTable] = useState<string | null>(null);
  const [hoveredRel, setHoveredRel] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [dragging, setDragging] = useState<"pan" | "table" | null>(null);

  const tableByName = useMemo(() => new Map(model.tables.map((t) => [t.name, t])), [model.tables]);
  const resolveName = useCallback(
    (raw: string) => model.tables.find((t) => t.name.toLowerCase() === raw.toLowerCase())?.name,
    [model.tables]
  );

  /* ── Neighbours & relation counts ── */
  const neighbors = useMemo(() => {
    const map = new Map<string, Set<string>>(model.tables.map((t) => [t.name, new Set()]));
    for (const r of model.relations) {
      const a = resolveName(r.sourceTable);
      const b = resolveName(r.targetTable);
      if (!a || !b) continue;
      map.get(a)!.add(b);
      map.get(b)!.add(a);
    }
    return map;
  }, [model.tables, model.relations, resolveName]);

  /* ── Visible tables ── */
  const visibleNames = useMemo(() => {
    let names = model.tables.map((t) => t.name).filter((n) => !hidden.has(n));
    if (selected && onlyNeighbors && tableByName.has(selected)) {
      const keep = new Set([selected, ...(neighbors.get(selected) ?? [])]);
      names = names.filter((n) => keep.has(n));
    }
    return new Set(names);
  }, [model.tables, hidden, selected, onlyNeighbors, neighbors, tableByName]);

  const positioned: PositionedTable[] = useMemo(
    () =>
      model.tables
        .filter((t) => visibleNames.has(t.name))
        .map((t) => {
          const pos = manual[t.name] ?? baseLayout[t.name] ?? { x: PADDING, y: PADDING };
          return { ...t, x: pos.x, y: pos.y, width: TABLE_WIDTH, height: tableHeight(t) };
        }),
    [model.tables, visibleNames, manual, baseLayout]
  );

  const connections = useMemo(
    () => computeConnections(model.relations, positioned, { headerHeight: HEADER_HEIGHT, rowHeight: ROW_HEIGHT }),
    [model.relations, positioned]
  );

  const searchLower = search.trim().toLowerCase();
  const matches = useCallback((name: string) => !!searchLower && name.toLowerCase().includes(searchLower), [searchLower]);

  /* ── Fit to view ── */
  const fitTo = useCallback((tables: PositionedTable[]) => {
    const el = containerRef.current;
    if (!el || tables.length === 0) return;
    const minX = Math.min(...tables.map((t) => t.x));
    const minY = Math.min(...tables.map((t) => t.y));
    const maxX = Math.max(...tables.map((t) => t.x + t.width));
    const maxY = Math.max(...tables.map((t) => t.y + t.height));
    const w = el.clientWidth;
    const h = el.clientHeight;
    const margin = 40;
    const k = clamp(Math.min((w - margin * 2) / (maxX - minX), (h - margin * 2) / (maxY - minY)), MIN_ZOOM, 1.2);
    setView({
      k,
      x: (w - (maxX - minX) * k) / 2 - minX * k,
      y: (h - (maxY - minY) * k) / 2 - minY * k,
    });
  }, []);

  const fitAll = useCallback(() => fitTo(positioned), [fitTo, positioned]);

  // Fit when the set of tables changes (new schema / preset) or on fullscreen toggle
  const positionedRef = useRef(positioned);
  useLayoutEffect(() => {
    positionedRef.current = positioned;
  });
  useLayoutEffect(() => {
    fitTo(positionedRef.current);
  }, [signature, fullscreen, panelOpen, fitTo]);

  // Re-fit when the "only neighbours" focus changes
  useEffect(() => {
    if (onlyNeighbors) fitTo(positionedRef.current);
  }, [onlyNeighbors, selected, fitTo]);

  /* ── Zoom ── */
  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = containerRef.current;
    if (!el) return;
    const px = cx ?? el.clientWidth / 2;
    const py = cy ?? el.clientHeight / 2;
    setView((v) => {
      const k = clamp(v.k * factor, MIN_ZOOM, MAX_ZOOM);
      const ratio = k / v.k;
      return { k, x: px - (px - v.x) * ratio, y: py - (py - v.y) * ratio };
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        // Pinch / Ctrl+wheel → zoom around cursor
        zoomAt(Math.exp(-e.deltaY * 0.0025), e.clientX - rect.left, e.clientY - rect.top);
      } else {
        // Plain wheel → pan (Shift = horizontal)
        const dx = e.shiftKey ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  /* ── Escape exits fullscreen ── */
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);

  /* ── Pointer interactions (pan + table drag) ── */
  const onBackgroundDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = { type: "pan", startX: e.clientX, startY: e.clientY, origin: view, moved: false };
    setDragging("pan");
  };

  const onTableDown = (e: React.PointerEvent, table: PositionedTable) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      type: "table",
      name: table.name,
      startX: e.clientX,
      startY: e.clientY,
      origin: { x: table.x, y: table.y },
      moved: false,
    };
    setDragging("table");
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    if (d.type === "pan") {
      setView({ ...d.origin, x: d.origin.x + dx, y: d.origin.y + dy });
    } else {
      const x = Math.round(d.origin.x + dx / view.k);
      const y = Math.round(d.origin.y + dy / view.k);
      setOverrides((o) => ({
        sig: signature,
        map: { ...(o.sig === signature ? o.map : {}), [d.name]: { x, y } },
      }));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragging(null);
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (!d || d.moved) return;
    // A click without movement: select a table / clear the selection
    if (d.type === "table") setSelected((s) => (s === d.name ? null : d.name));
    else if (!onlyNeighbors) setSelected(null);
  };

  /* ── Filter actions ── */
  const toggleHidden = (name: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  const showAll = () => setHidden(new Set());
  const hideAll = () => setHidden(new Set(model.tables.map((t) => t.name)));
  const onlyMatching = () => {
    if (!searchLower) return;
    setHidden(new Set(model.tables.filter((t) => !t.name.toLowerCase().includes(searchLower)).map((t) => t.name)));
  };

  const focusTable = (name: string) => {
    setHidden((h) => {
      if (!h.has(name)) return h;
      const next = new Set(h);
      next.delete(name);
      return next;
    });
    setSelected(name);
    const el = containerRef.current;
    const pos = manual[name] ?? baseLayout[name];
    const t = tableByName.get(name);
    if (!el || !pos || !t) return;
    const k = Math.max(view.k, 0.8);
    setView({
      k,
      x: el.clientWidth / 2 - (pos.x + TABLE_WIDTH / 2) * k,
      y: el.clientHeight / 2 - (pos.y + tableHeight(t) / 2) * k,
    });
  };

  const resetLayout = () => {
    setOverrides({ sig: signature, map: {} });
    requestAnimationFrame(() => fitTo(positionedRef.current));
  };

  /* ── SVG export (whole visible diagram, untransformed) ── */
  const downloadSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl || positioned.length === 0) return;
    const minX = Math.min(...positioned.map((t) => t.x)) - PADDING;
    const minY = Math.min(...positioned.map((t) => t.y)) - PADDING;
    const maxX = Math.max(...positioned.map((t) => t.x + t.width)) + PADDING + 80;
    const maxY = Math.max(...positioned.map((t) => t.y + t.height)) + PADDING;
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(maxX - minX));
    clone.setAttribute("height", String(maxY - minY));
    clone.setAttribute("viewBox", `${minX} ${minY} ${maxX - minX} ${maxY - minY}`);
    clone.removeAttribute("class");
    clone.querySelector("[data-viewport]")?.removeAttribute("transform");
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("x", String(minX));
    bg.setAttribute("y", String(minY));
    bg.setAttribute("width", String(maxX - minX));
    bg.setAttribute("height", String(maxY - minY));
    bg.setAttribute("fill", "#020617");
    clone.insertBefore(bg, clone.firstChild?.nextSibling ?? null);
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "erd-diagram.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ── Highlight logic ── */
  const activeTable = hoveredTable ?? selected;
  const relIsActive = (c: { id: string; sourceTable: string; targetTable: string }) =>
    hoveredRel === c.id ||
    (!!activeTable &&
      (c.sourceTable.toLowerCase() === activeTable.toLowerCase() ||
        c.targetTable.toLowerCase() === activeTable.toLowerCase()));
  const activeNeighbors = activeTable ? neighbors.get(activeTable) : undefined;
  const tableIsDimmed = (name: string) => {
    if (searchLower) return !matches(name);
    if (activeTable) return name !== activeTable && !activeNeighbors?.has(name);
    return false;
  };

  const listTables = model.tables.filter((t) => !searchLower || t.name.toLowerCase().includes(searchLower));

  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-xl border bg-slate-950 text-slate-200",
        fullscreen ? "fixed inset-3 z-50 shadow-2xl" : "h-[680px]"
      )}
    >
      {/* ── Filter panel ── */}
      {panelOpen && (
        <aside className="flex w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-900/80">
          <div className="space-y-2 border-b border-slate-800 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Filter className="size-3.5" /> Lọc bảng
              </span>
              <span className="text-[11px] text-slate-500">
                {visibleNames.size}/{model.tables.length} hiển thị
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                type="text"
                placeholder="Tìm bảng..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 border-slate-700 bg-slate-950 pl-7 pr-7 font-mono text-xs text-slate-200"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                  aria-label="Xoá tìm kiếm"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              <PanelButton onClick={showAll}>Hiện tất cả</PanelButton>
              <PanelButton onClick={hideAll}>Ẩn tất cả</PanelButton>
              <PanelButton onClick={onlyMatching} disabled={!searchLower}>
                Chỉ bảng khớp
              </PanelButton>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                className="accent-emerald-500"
                checked={onlyNeighbors}
                onChange={(e) => setOnlyNeighbors(e.target.checked)}
              />
              Chỉ hiện bảng liên quan
              {selected ? <span className="truncate font-mono text-emerald-400">{selected}</span> : null}
            </label>
            {onlyNeighbors && !selected && (
              <p className="text-[11px] text-slate-500">Bấm chọn một bảng để xem các bảng liên quan.</p>
            )}
          </div>
          <ul className="flex-1 overflow-y-auto p-1.5">
            {listTables.map((t) => {
              const isHidden = hidden.has(t.name);
              const relCount = neighbors.get(t.name)?.size ?? 0;
              return (
                <li key={t.name}>
                  <div
                    className={cn(
                      "group flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs",
                      selected === t.name ? "bg-emerald-500/15 text-emerald-300" : "hover:bg-slate-800/70"
                    )}
                    onMouseEnter={() => !isHidden && setHoveredTable(t.name)}
                    onMouseLeave={() => setHoveredTable(null)}
                  >
                    <button
                      type="button"
                      onClick={() => toggleHidden(t.name)}
                      className={cn("shrink-0 p-0.5", isHidden ? "text-slate-600" : "text-emerald-400")}
                      title={isHidden ? "Hiện bảng" : "Ẩn bảng"}
                    >
                      {isHidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => focusTable(t.name)}
                      className={cn("min-w-0 flex-1 truncate text-left font-mono", isHidden && "text-slate-600 line-through")}
                      title="Chọn & di chuyển tới bảng"
                    >
                      {t.name}
                    </button>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {t.columns.length}c · {relCount}r
                    </span>
                  </div>
                </li>
              );
            })}
            {listTables.length === 0 && <li className="p-3 text-center text-xs text-slate-500">Không có bảng khớp.</li>}
          </ul>
        </aside>
      )}

      {/* ── Canvas ── */}
      <div ref={containerRef} className="relative min-w-0 flex-1 overflow-hidden">
        {/* Dot grid follows pan/zoom */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: "radial-gradient(#34d399 1px, transparent 1px)",
            backgroundSize: `${24 * view.k}px ${24 * view.k}px`,
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
        />

        <svg
          ref={svgRef}
          className={cn(
            "absolute inset-0 h-full w-full touch-none select-none",
            dragging === "pan" ? "cursor-grabbing" : "cursor-grab"
          )}
          onPointerDown={onBackgroundDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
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
            <marker
              id="erd-arrow-dim"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#065f46" />
            </marker>
          </defs>

          <g data-viewport transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {/* Relations (inactive first, active on top) */}
            {[...connections]
              .sort((a, b) => Number(relIsActive(a)) - Number(relIsActive(b)))
              .map((conn) => {
                const active = relIsActive(conn);
                const dim = !active && (!!activeTable || !!searchLower);
                return (
                  <g key={conn.id}>
                    {/* Wide invisible hit area */}
                    <path
                      d={conn.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={10}
                      onMouseEnter={() => setHoveredRel(conn.id)}
                      onMouseLeave={() => setHoveredRel(null)}
                    >
                      <title>{`${conn.sourceTable}.${conn.sourceColumn} → ${conn.targetTable}.${conn.targetColumn}`}</title>
                    </path>
                    <path
                      d={conn.path}
                      fill="none"
                      pointerEvents="none"
                      stroke={active ? "#34d399" : dim ? "#065f46" : "#059669"}
                      strokeWidth={active ? 2.5 : 1.5}
                      strokeDasharray={active ? undefined : "4 3"}
                      opacity={dim ? 0.45 : active ? 1 : 0.8}
                      markerEnd={dim ? "url(#erd-arrow-dim)" : "url(#erd-arrow)"}
                    />
                    <circle
                      cx={conn.startX}
                      cy={conn.startY}
                      r={active ? 4 : 3}
                      fill={dim ? "#065f46" : "#34d399"}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}

            {/* Tables */}
            {positioned.map((table) => {
              const isSelected = selected === table.name;
              const isMatch = matches(table.name);
              const dimmed = tableIsDimmed(table.name);
              const highlight = isSelected || isMatch || hoveredTable === table.name;
              return (
                <g
                  key={table.name}
                  transform={`translate(${table.x} ${table.y})`}
                  opacity={dimmed ? 0.35 : 1}
                  className={dragging === "table" ? "cursor-grabbing" : "cursor-move"}
                  onPointerDown={(e) => onTableDown(e, table)}
                  onMouseEnter={() => !dragging && setHoveredTable(table.name)}
                  onMouseLeave={() => setHoveredTable(null)}
                >
                  <rect
                    width={table.width}
                    height={table.height}
                    rx="8"
                    fill="#0f172a"
                    stroke={highlight ? "#10b981" : "#1e293b"}
                    strokeWidth={highlight ? 2 : 1}
                  />
                  <rect width={table.width} height={HEADER_HEIGHT} rx="8" fill={isSelected ? "#064e3b" : "#1e293b"} />
                  <rect y={HEADER_HEIGHT - 8} width={table.width} height="8" fill={isSelected ? "#064e3b" : "#1e293b"} />
                  <text
                    x="14"
                    y="23"
                    fill="#f8fafc"
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                    fontSize="13"
                    fontWeight="700"
                  >
                    {table.name}
                  </text>
                  <text x={table.width - 14} y="23" textAnchor="end" fill="#64748b" fontFamily="monospace" fontSize="10">
                    {table.columns.length} cols
                  </text>

                  {table.columns.map((col, ci) => {
                    const rowY = HEADER_HEIGHT + ci * ROW_HEIGHT;
                    const textY = rowY + 17;
                    return (
                      <g key={col.name}>
                        {ci % 2 === 1 && <rect y={rowY} width={table.width} height={ROW_HEIGHT} fill="#0b1329" opacity="0.6" />}
                        {col.isPrimary && (
                          <text x="12" y={textY} fill="#f59e0b" fontFamily="monospace" fontSize="9" fontWeight="800">
                            PK
                          </text>
                        )}
                        {!col.isPrimary && col.isForeignKey && (
                          <text x="12" y={textY} fill="#34d399" fontFamily="monospace" fontSize="9" fontWeight="800">
                            FK
                          </text>
                        )}
                        <text
                          x={col.isPrimary || col.isForeignKey ? 34 : 14}
                          y={textY}
                          fill={col.isPrimary ? "#38bdf8" : "#e2e8f0"}
                          fontFamily="monospace"
                          fontSize="11"
                          fontWeight={col.isPrimary ? 700 : 400}
                        >
                          {col.name}
                        </text>
                        <text
                          x={table.width - 12}
                          y={textY}
                          textAnchor="end"
                          fill="#64748b"
                          fontFamily="monospace"
                          fontSize="10"
                        >
                          {col.type.length > 16 ? `${col.type.slice(0, 15)}…` : col.type}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>

        {positioned.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-500">
            Tất cả bảng đang bị ẩn — dùng bộ lọc bên trái để hiện lại.
          </div>
        )}

        {/* ── Toolbar ── */}
        <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1 shadow-lg backdrop-blur">
          <ToolButton title={panelOpen ? "Ẩn bộ lọc" : "Hiện bộ lọc"} onClick={() => setPanelOpen((v) => !v)} active={panelOpen}>
            <Filter className="size-3.5" />
          </ToolButton>
          <div className="mx-0.5 h-4 w-px bg-slate-700" />
          <ToolButton title="Thu nhỏ" onClick={() => zoomAt(1 / 1.2)}>
            <Minus className="size-3.5" />
          </ToolButton>
          <button
            type="button"
            onClick={() => zoomAt(1 / view.k)}
            className="w-12 rounded px-1 py-1 text-center font-mono text-[11px] text-slate-300 hover:bg-slate-800"
            title="Về 100%"
          >
            {Math.round(view.k * 100)}%
          </button>
          <ToolButton title="Phóng to" onClick={() => zoomAt(1.2)}>
            <Plus className="size-3.5" />
          </ToolButton>
          <ToolButton title="Xem toàn bộ sơ đồ" onClick={fitAll}>
            <Maximize className="size-3.5" />
          </ToolButton>
          {selected && (
            <ToolButton title={`Căn giữa bảng ${selected}`} onClick={() => focusTable(selected)}>
              <Focus className="size-3.5" />
            </ToolButton>
          )}
          <div className="mx-0.5 h-4 w-px bg-slate-700" />
          <ToolButton title="Sắp xếp lại bố cục mặc định" onClick={resetLayout}>
            <LayoutGrid className="size-3.5" />
          </ToolButton>
          <ToolButton title="Tải SVG" onClick={downloadSvg}>
            <Download className="size-3.5" />
          </ToolButton>
          <ToolButton title={fullscreen ? "Thoát toàn màn hình (Esc)" : "Toàn màn hình"} onClick={() => setFullscreen((v) => !v)}>
            {fullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </ToolButton>
        </div>

        <div className="pointer-events-none absolute bottom-2 right-3 text-[11px] text-slate-500">
          Kéo bảng để di chuyển · Kéo nền / cuộn để pan · Ctrl + cuộn để zoom · Bấm bảng để chọn
        </div>
      </div>
    </div>
  );
}

function ToolButton({
  children,
  title,
  onClick,
  active,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        "size-7 text-slate-300 hover:bg-slate-800 hover:text-white",
        active && "bg-slate-800 text-emerald-400"
      )}
    >
      {children}
    </Button>
  );
}

function PanelButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded border border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
