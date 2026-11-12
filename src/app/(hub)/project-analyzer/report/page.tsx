"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ProjectAnalysisReport } from "@/modules/project-analyzer/service";
import { buildProjectAssessment, buildProjectFunctionCatalog, translateProjectModuleName } from "@/modules/project-analyzer/service";

const STORAGE_KEY = "project-analyzer-last-report";

function readStoredReport(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribeStoredReport(onChange: () => void) {
  const handler = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

function scoreBadge(value: number) {
  if (value >= 80) return "text-emerald-700 dark:text-emerald-300";
  if (value >= 60) return "text-amber-700 dark:text-amber-300";
  return "text-red-700 dark:text-red-300";
}

function groupApiRoutes(routes: { path: string; method: string; file: string }[]) {
  const groups = new Map<string, { label: string; routes: typeof routes }>();

  for (const route of routes) {
    const segments = route.path.replace(/^\//, "").split("/").filter(Boolean);
    const groupKey = segments[0] ?? "general";
    const label = segments[0] ? segments[0].replace(/[-_]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "General";

    if (!groups.has(groupKey)) {
      groups.set(groupKey, { label, routes: [] });
    }

    groups.get(groupKey)!.routes.push(route);
  }

  return [...groups.entries()]
    .map(([key, group]) => ({ key, label: group.label, routes: group.routes.sort((a, b) => a.path.localeCompare(b.path)) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

type TableBox = { x: number; y: number; width: number; height: number };

export function buildRelationPath({
  from,
  to,
  fromAnchor,
  toAnchor,
}: {
  from: TableBox;
  to: TableBox;
  fromAnchor?: { x: number; y: number };
  toAnchor?: { x: number; y: number };
}) {
  const startX = fromAnchor?.x ?? from.x + from.width;
  const endX = toAnchor?.x ?? to.x;
  const startY = fromAnchor?.y ?? from.y + from.height / 2;
  const endY = toAnchor?.y ?? to.y + to.height / 2;
  const horizontalShift = Math.max(18, Math.abs(endX - startX) * 0.35);

  if (endX >= startX) {
    return `M ${startX} ${startY} L ${startX + horizontalShift} ${startY} L ${startX + horizontalShift} ${endY} L ${endX} ${endY}`;
  }

  return `M ${startX} ${startY} L ${startX - horizontalShift} ${startY} L ${startX - horizontalShift} ${endY} L ${endX} ${endY}`;
}

function createErdLayout(
  tables: { name: string; columns: string[] }[],
  relations: { fromTable: string; fromColumn: string; toTable: string; toColumn: string; kind: string }[],
) {
  const width = 180;
  const height = 130;
  const columns = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(tables.length || 1))));
  const rows = Math.ceil((tables.length || 1) / columns);

  const positions = new Map<string, { x: number; y: number; width: number; height: number }>();
  tables.forEach((table, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    positions.set(table.name, {
      x: 30 + col * (width + 26),
      y: 30 + row * (height + 26),
      width,
      height: Math.max(height, 32 + table.columns.length * 18),
    });
  });

  return {
    positions,
    width: Math.max(780, columns * width + (columns + 1) * 30),
    height: Math.max(320, rows * height + (rows + 1) * 30),
    relations,
  };
}

export default function ProjectAnalyzerReportPage() {
  const rawReport = useSyncExternalStore(subscribeStoredReport, readStoredReport, () => null);
  const report = useMemo(() => {
    if (!rawReport) return null;
    try {
      return JSON.parse(rawReport) as ProjectAnalysisReport;
    } catch {
      return null;
    }
  }, [rawReport]);
  const [activeTab, setActiveTab] = useState<"overview" | "features" | "api" | "database" | "quality">("overview");
  const [hiddenTables, setHiddenTables] = useState<Record<string, boolean>>({});
  const [tablePositions, setTablePositions] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingTable, setDraggingTable] = useState<{ tableName: string; offsetX: number; offsetY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);


  const assessment = useMemo(() => (report ? buildProjectAssessment(report) : null), [report]);
  const routeGroups = useMemo(() => (report ? groupApiRoutes(report.api.routes) : []), [report]);
  const moduleFlows = useMemo(() => {
    if (!report) return [];

    const baseModules = report.structure.modules.length > 0 ? report.structure.modules : ["app", "components", "core", "modules", "api"];

    return baseModules.slice(0, 6).map((moduleName, index) => {
      const normalized = moduleName.toLowerCase();
      const routeMatches = report.api.routes.filter((route) => route.file.includes(moduleName) || route.path.includes(normalized));
      const tableMatches = report.database.tables.filter((table) => table.source.includes(moduleName) || table.name.toLowerCase().includes(normalized.replace(/s$/, "")));
      const role = normalized.includes("api") || normalized.includes("route")
        ? "Request handling layer"
        : normalized.includes("core") || normalized.includes("service") || normalized.includes("lib")
          ? "Business logic layer"
          : normalized.includes("model") || normalized.includes("db") || normalized.includes("schema")
            ? "Persistence layer"
            : "Feature / presentation layer";

      return {
        name: translateProjectModuleName(moduleName),
        role,
        entry: report.structure.entryPoints[index] ?? report.api.frontendRoutes[index]?.path ?? "/entry",
        routeCount: routeMatches.length,
        tableCount: tableMatches.length,
        steps: [
          `Entry: ${report.api.frontendRoutes[index]?.path ?? "/ui"}`,
          `Process: ${routeMatches.length > 0 ? `${routeMatches.length} endpoint(s) handled` : "internal logic / business flow"}`,
          `Data: ${tableMatches.length > 0 ? `${tableMatches.length} table(s) involved` : "no direct persistence"}`,
          "Output: render response / persist result / continue workflow",
        ],
      };
    });
  }, [report]);
  const visibleTables = useMemo(() => (report ? report.database.tables.filter((table) => !hiddenTables[table.name]) : []), [report, hiddenTables]);


  const erdLayout = useMemo(() => {
    if (!report) return null;

    const layout = createErdLayout(visibleTables, report.database.erd ?? []);
    const positions = new Map<string, { x: number; y: number; width: number; height: number }>();

    visibleTables.forEach((table) => {
      const defaultPosition = layout.positions.get(table.name) ?? { x: 40, y: 40, width: 180, height: 130 };
      const position = tablePositions[table.name] ?? { x: defaultPosition.x, y: defaultPosition.y };
      positions.set(table.name, {
        x: position.x,
        y: position.y,
        width: defaultPosition.width,
        height: Math.max(defaultPosition.height, 32 + table.columns.length * 18),
      });
    });

    return {
      ...layout,
      positions,
    };
  }, [report, visibleTables, tablePositions]);

  const getSvgPoint = (event: React.PointerEvent<SVGGElement | SVGSVGElement>) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const svg = svgRef.current;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const transformed = point.matrixTransform(svg.getScreenCTM()?.inverse() ?? new DOMMatrix());
    return { x: transformed.x, y: transformed.y };
  };

  const handleTablePointerDown = (tableName: string, event: React.PointerEvent<SVGGElement>) => {
    if (!svgRef.current) return;
    const current = erdLayout?.positions.get(tableName) ?? { x: 0, y: 0 };
    const pointer = getSvgPoint(event);
    setDraggingTable({ tableName, offsetX: pointer.x - current.x, offsetY: pointer.y - current.y });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
  };

  const handleBoardPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingTable || !erdLayout) return;
    const pointer = getSvgPoint(event);
    const nextX = Math.min(Math.max(pointer.x - draggingTable.offsetX, 16), Math.max(16, erdLayout.width - 220));
    const nextY = Math.min(Math.max(pointer.y - draggingTable.offsetY, 16), Math.max(16, erdLayout.height - 120));

    setTablePositions((previous) => ({
      ...previous,
      [draggingTable.tableName]: { x: nextX, y: nextY },
    }));
  };

  const handleBoardPointerUp = () => setDraggingTable(null);

  const projectFunctionCatalog = useMemo(() => (report ? buildProjectFunctionCatalog(report) : []), [report]);

  const stackSummary = useMemo(() => ({
    languages: report?.technology.languages.map((item) => item.name).join(", ") || "Not detected",
    frameworks: report?.technology.frameworks.map((item) => item.name).join(", ") || "Not detected",
    runtime: report?.technology.runtime.join(", ") || "Not detected",
    packageManager: report?.technology.packageManager || "Not detected",
  }), [report]);

  const architectureFacts = useMemo(() => ({
    stack: report?.technology.frameworks.map((item) => item.name).join(", ") || "Không xác định",
    dbProvider: report?.database.provider || "Không xác định",
    moduleTopology: report?.structure.modules.length ? report.structure.modules.map(translateProjectModuleName) : ["Không xác định"],
    entryPoints: report?.structure.entryPoints.slice(0, 3) ?? [],
    apiSamples: report?.api.routes.slice(0, 5) ?? [],
    persistenceSamples: report?.database.tables.slice(0, 5) ?? [],
    securitySignals: report?.warnings.length ? report.warnings.map((item) => item.message) : ["Không có cảnh báo bảo mật nghiêm trọng."],
  }), [report]);

  const moduleTableRows = useMemo(() => {
    if (!report) return [];

    const modules = report.structure.modules.length > 0 ? report.structure.modules : ["app", "components", "core", "modules", "api"];

    return modules.slice(0, 8).map((moduleName) => {
      const raw = moduleName.toLowerCase();
      const translated = translateProjectModuleName(moduleName);
      const relatedTables = report.database.tables
        .filter((table) => {
          const name = table.name.toLowerCase();
          const keywords = [
            "user", "customer", "product", "order", "partner", "payment", "inventory", "report", "setting", "notification", "category",
          ];
          return keywords.some((keyword) => name.includes(keyword) || raw.includes(keyword));
        })
        .slice(0, 4)
        .map((table) => table.name);

      const routeHints = report.api.routes
        .filter((route) => raw.includes("api") || route.path.toLowerCase().includes(raw) || route.file.toLowerCase().includes(raw))
        .slice(0, 3)
        .map((route) => `${route.method} ${route.path}`);

      const purposeMap: Record<string, string> = {
        user: "Quản lý hồ sơ, phân quyền và đăng nhập cho người dùng.",
        customer: "Quản lý khách hàng, lịch sử tương tác và nhu cầu mua hàng.",
        product: "Quản lý sản phẩm, thuộc tính, giá và danh mục hàng hóa.",
        order: "Quản lý đơn hàng, trạng thái giao dịch và bán hàng.",
        partner: "Quản lý đối tác, nhà cung cấp và mối quan hệ kinh doanh.",
        payment: "Xử lý thanh toán, giao dịch và xác nhận tài chính.",
        inventory: "Theo dõi tồn kho, xuất nhập và trạng thái hàng hóa.",
        report: "Thống kê, báo cáo và phân tích dữ liệu hoạt động.",
        setting: "Cấu hình hệ thống, quy định và tùy chọn vận hành.",
        notification: "Gửi thông báo, nhắc nhở và cập nhật trạng thái cho người dùng.",
      };

      let purpose = "Chức năng nghiệp vụ chính của module ứng với luồng xử lý dự án.";
      for (const [keyword, text] of Object.entries(purposeMap)) {
        if (raw.includes(keyword)) {
          purpose = text;
          break;
        }
      }

      const workflow = routeHints.length > 0
        ? `${routeHints.join("; ")}`
        : relatedTables.length > 0
          ? `Truy cập dữ liệu ${relatedTables.join(", ")} để xử lý nghiệp vụ.`
          : "Xử lý dữ liệu nội bộ và gửi phản hồi cho UI hoặc API.";

      return {
        module: translated,
        purpose,
        data: relatedTables.length > 0 ? relatedTables.join(", ") : "Dữ liệu nội bộ / cấu hình",
        operations: routeHints.length > 0 ? routeHints.join(" • ") : "Xem, tạo, cập nhật, xóa dữ liệu",
        workflow,
      };
    });
  }, [report]);

  const moduleDetailRows = useMemo(() => {
    if (!report) return [];

    return moduleTableRows.map((row) => ({
      module: row.module,
      target: row.purpose,
      actors: row.module.includes("Người dùng") || row.module.includes("Khách hàng") ? "Người dùng, khách hàng, admin" : row.module.includes("Đối tác") ? "Đối tác, quản lý, admin" : row.module.includes("Bán hàng") ? "Nhân viên bán hàng, quản lý, khách hàng" : row.module.includes("Sản phẩm") ? "Quản lý sản phẩm, nhân viên, đối tác" : "Admin, người dùng, hệ thống",
      data: row.data,
      process: row.workflow,
      risk: row.module.includes("Thanh toán") || row.module.includes("Bán hàng") ? "Rủi ro sai trạng thái đơn hàng hoặc giao dịch không đồng bộ." : row.module.includes("Người dùng") ? "Rủi ro quyền truy cập hoặc dữ liệu cá nhân chưa được bảo vệ." : "Rủi ro phụ thuộc logic nghiệp vụ hoặc thiếu kiểm tra dữ liệu.",
      recommendation: row.module.includes("Thanh toán") ? "Cần thêm kiểm tra xác thực giao dịch và log nghiệp vụ rõ ràng." : row.module.includes("Người dùng") ? "Tách quyền theo vai trò rõ ràng và bảo vệ dữ liệu nhạy cảm." : "Tối ưu hợp nhất flow và thêm kiểm tra điều kiện nghiệp vụ trước khi lưu dữ liệu.",
    }));
  }, [moduleTableRows, report]);

  const tabs = [
    { id: "overview", label: "1. Tổng quan" },
    { id: "features", label: "2. Chức năng nghiệp vụ" },
    { id: "api", label: "3. API" },
    { id: "database", label: "4. CSDL / ERD" },
    { id: "quality", label: "5. Đánh giá" },
  ] as const;

  const downloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(report.summary.projectName || "project-analysis").replace(/\s+/g, "-").toLowerCase()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const printPdf = () => {
    window.print();
  };

  if (!report || !assessment) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 md:px-8">
        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <h1 className="text-2xl font-bold">Báo cáo phân tích</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Chưa có kết quả phân tích nào được lưu. Vui lòng chạy một lần phân tích trên trang <span className="font-medium text-foreground">Phân tích</span> trước khi xem báo cáo.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="report-shell mx-auto max-w-6xl px-4 py-8 md:px-8">
      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          .report-shell {
            max-width: 100% !important;
            padding: 0 !important;
          }

          button {
            display: none !important;
          }
        }
      `}</style>

      <section className="rounded-2xl border bg-gradient-to-br from-cyan-500/10 via-sky-500/5 to-violet-500/10 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.28em] text-cyan-700 dark:text-cyan-300">Project Analysis Report</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Báo cáo phân tích hệ thống {report.summary.projectName}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Tài liệu đánh giá kiến trúc, chức năng nghiệp vụ, API, dữ liệu và mức độ sẵn sàng triển khai.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={downloadJson} className="rounded-xl border bg-background px-3 py-2 text-sm font-medium">Export JSON</button>
            <button onClick={printPdf} className="rounded-xl bg-cyan-600 px-3 py-2 text-sm font-medium text-white">Print / PDF</button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Overall</p>
            <p className={`mt-2 text-2xl font-bold ${scoreBadge(assessment.overallScore)}`}>{assessment.overallScore}/100</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Architecture</p>
            <p className={`mt-2 text-2xl font-bold ${scoreBadge(assessment.architectureScore)}`}>{assessment.architectureScore}/100</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Security</p>
            <p className={`mt-2 text-2xl font-bold ${scoreBadge(assessment.securityScore)}`}>{assessment.securityScore}/100</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Compliance</p>
            <p className={`mt-2 text-2xl font-bold ${scoreBadge(assessment.complianceScore)}`}>{assessment.complianceScore}/100</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-4">
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Languages</p>
            <p className="mt-2 text-sm font-medium text-foreground">{stackSummary.languages}</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Frameworks</p>
            <p className="mt-2 text-sm font-medium text-foreground">{stackSummary.frameworks}</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Runtime</p>
            <p className="mt-2 text-sm font-medium text-foreground">{stackSummary.runtime}</p>
          </div>
          <div className="rounded-xl border bg-card/80 p-4">
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Package</p>
            <p className="mt-2 text-sm font-medium text-foreground">{stackSummary.packageManager}</p>
          </div>
        </div>
      </section>

      <div className="mt-6 rounded-2xl border bg-card p-3 shadow-sm">
        <div className="mb-2 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Mục lục báo cáo</div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full border px-3 py-2 text-sm font-medium transition ${
                activeTab === tab.id
                  ? "border-cyan-500 bg-cyan-600 text-white shadow-sm"
                  : "border-slate-300 bg-background text-foreground hover:border-cyan-300 hover:bg-cyan-50 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "overview" && (
        <section className="mt-8 grid w-full gap-6 lg:grid-cols-1">
          <div className="w-full rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">1. Executive summary</h2>
            <p className="mt-3 text-base font-medium text-foreground">{assessment.executiveSummary.headline}</p>

            <div className="mt-5 grid gap-4 xl:grid-cols-2">
              <div className="rounded-xl border bg-muted/30 p-3">
                <h3 className="font-medium">Điểm mạnh</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {assessment.executiveSummary.strengths.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
              <div className="rounded-xl border bg-muted/30 p-3">
                <h3 className="font-medium">Rủi ro</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {assessment.executiveSummary.risks.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            </div>

            <div className="mt-5 rounded-xl border bg-sky-50/70 p-3 dark:bg-sky-950/20">
              <h3 className="font-medium text-sky-800 dark:text-sky-200">Module map</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {report.structure.modules.length > 0 ? report.structure.modules.map((module) => (
                  <span key={module} className="rounded-full border border-sky-200 bg-white px-2 py-1 text-xs font-medium text-sky-700 dark:border-sky-900 dark:bg-slate-900 dark:text-sky-300">
                    {translateProjectModuleName(module)}
                  </span>
                )) : <span className="text-sm text-muted-foreground">Không xác định module rõ ràng.</span>}
              </div>
            </div>

            <div className="mt-5">
              <h3 className="font-medium">Từng chức năng dự án</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {projectFunctionCatalog.map((item) => (
                  <div key={item.module} className="rounded-xl border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-foreground">{item.module}</span>
                      <span className="rounded-full bg-cyan-100 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-200">Function</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{item.description}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {item.functions.map((fn) => <li key={`${item.module}-${fn}`}>{fn}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <h3 className="font-medium">Luồng hoạt động từng module</h3>
              <div className="mt-3 space-y-3">
                {moduleFlows.length > 0 ? moduleFlows.map((flow) => (
                  <div key={flow.name} className="rounded-xl border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{flow.name}</span>
                      <span className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-violet-700 dark:bg-violet-950/40 dark:text-violet-200">
                        {flow.role}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      {flow.steps.map((step, index) => (
                        <span key={`${flow.name}-${step}`} className="flex items-center gap-2">
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700 dark:bg-slate-700 dark:text-slate-100">{index + 1}</span>
                          {step}
                          {index < flow.steps.length - 1 && <span className="text-slate-400">→</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                )) : <p className="text-sm text-muted-foreground">Không có mô hình module nào đủ để mô tả luồng hoạt động.</p>}
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === "features" && (
        <section className="mt-8 grid w-full gap-6 lg:grid-cols-1">
          <div className="w-full rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">2. Chức năng nghiệp vụ</h2>

            <div className="mt-6 w-full overflow-x-auto">
              <h3 className="font-medium">Bảng module dự án</h3>
              <div className="mt-3 w-full overflow-hidden rounded-xl border">
                <table className="w-full min-w-[1200px] divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Module</th>
                      <th className="px-3 py-2 font-semibold">Chức năng</th>
                      <th className="px-3 py-2 font-semibold">Dữ liệu liên quan</th>
                      <th className="px-3 py-2 font-semibold">Thao tác chính</th>
                      <th className="px-3 py-2 font-semibold">Luồng xử lý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-900">
                    {moduleTableRows.map((row) => (
                      <tr key={row.module} className="align-top">
                        <td className="px-3 py-2 font-medium text-foreground">{row.module}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.purpose}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.data}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.operations}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.workflow}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 w-full overflow-x-auto">
              <h3 className="font-medium">Bảng module nghiệp vụ chi tiết</h3>
              <div className="mt-3 w-full overflow-hidden rounded-xl border">
                <table className="w-full min-w-[1200px] divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Module</th>
                      <th className="px-3 py-2 font-semibold">Mục tiêu</th>
                      <th className="px-3 py-2 font-semibold">Người dùng / bên liên quan</th>
                      <th className="px-3 py-2 font-semibold">Dữ liệu</th>
                      <th className="px-3 py-2 font-semibold">Quy trình</th>
                      <th className="px-3 py-2 font-semibold">Rủi ro</th>
                      <th className="px-3 py-2 font-semibold">Khuyến nghị</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-900">
                    {moduleDetailRows.map((row) => (
                      <tr key={row.module} className="align-top">
                        <td className="px-3 py-2 font-medium text-foreground">{row.module}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.target}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.actors}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.data}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.process}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.risk}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.recommendation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === "api" && (
        <section className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="text-lg font-semibold">3. API routes catalog</h2>

          {routeGroups.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Không trích xuất được endpoint nào từ cấu trúc hiện tại.</p>
          ) : (
            <div className="mt-5 space-y-5">
              {routeGroups.map((group) => (
                <div key={group.key} className="rounded-2xl border bg-muted/20 p-4">
                  <h3 className="text-base font-semibold text-foreground">{group.label}</h3>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {group.routes.map((route) => (
                      <div key={`${route.method}-${route.path}-${route.file}`} className="rounded-xl border bg-background p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                            {route.method}
                          </span>
                          <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{route.file}</span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-foreground">{route.path}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "database" && (
        <section className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="text-lg font-semibold">4. Database schema and relation map</h2>

          {report.database.tables.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Không phát hiện schema dữ liệu rõ ràng trong codebase.</p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                {report.database.tables.map((table) => {
                  const isHidden = !!hiddenTables[table.name];
                  return (
                    <button
                      key={table.name}
                      type="button"
                      onClick={() => setHiddenTables((prev) => ({ ...prev, [table.name]: !isHidden }))}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        isHidden
                          ? "border-slate-300 bg-slate-100 text-slate-500"
                          : "border-sky-300 bg-sky-50 text-sky-700"
                      }`}
                    >
                      {isHidden ? "Hiện bảng" : "Ẩn bảng"} · {table.name}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 overflow-auto rounded-xl border bg-muted/30 p-3">
                {visibleTables.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Không có bảng nào được hiển thị.</p>
                ) : erdLayout ? (
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${erdLayout.width} ${erdLayout.height}`}
                    className="min-h-[360px] w-full overflow-visible rounded-lg bg-white p-2 dark:bg-slate-950"
                    onPointerMove={handleBoardPointerMove}
                    onPointerUp={handleBoardPointerUp}
                    onPointerLeave={handleBoardPointerUp}
                  >
                    <defs>
                      <marker id="erdArrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
                        <path d="M0,0 L0,6 L9,3 z" fill="#0f172a" />
                      </marker>
                    </defs>

                    {erdLayout.relations.map((relation) => {
                      const fromPos = erdLayout.positions.get(relation.fromTable);
                      const toPos = erdLayout.positions.get(relation.toTable);
                      if (!fromPos || !toPos) return null;

                      const fromTable = report.database.tables.find((table) => table.name === relation.fromTable);
                      const toTable = report.database.tables.find((table) => table.name === relation.toTable);
                      const fromIndex = fromTable?.columns.findIndex((column) => column === relation.fromColumn) ?? 0;
                      const toIndex = toTable?.columns.findIndex((column) => column === relation.toColumn) ?? 0;
                      const rowHeight = 17;
                      const fromAnchor = {
                        x: fromPos.x + fromPos.width,
                        y: fromPos.y + 30 + fromIndex * rowHeight + 8,
                      };
                      const toAnchor = {
                        x: toPos.x,
                        y: toPos.y + 30 + toIndex * rowHeight + 8,
                      };

                      return (
                        <path
                          key={`${relation.fromTable}-${relation.fromColumn}-${relation.toTable}-${relation.toColumn}`}
                          d={buildRelationPath({
                            from: fromPos,
                            to: toPos,
                            fromAnchor,
                            toAnchor,
                          })}
                          stroke="#111827"
                          strokeWidth="2.4"
                          fill="none"
                          markerEnd="url(#erdArrow)"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={relation.kind === "many-to-one" ? "0" : "6 4"}
                        />
                      );
                    })}

                    {visibleTables.map((table) => {
                      const pos = erdLayout.positions.get(table.name);
                      if (!pos) return null;

                      const fkColumns = new Set((report.database.erd ?? []).filter((relation) => relation.fromTable === table.name).map((relation) => relation.fromColumn));
                      const displayColumns = table.columns.slice(0, 8);
                      const boxHeight = 32 + displayColumns.length * 17;

                      const inferColumnType = (column: string) => {
                        const low = column.toLowerCase();
                        if (low === "id" || low.endsWith("_id")) return "int";
                        if (low.includes("email") || low.includes("name") || low.includes("title") || low.includes("slug")) return "varchar(191)";
                        if (low.includes("created_at") || low.includes("updated_at") || low.includes("deleted_at")) return "datetime(3)";
                        if (low.includes("is_") || low.includes("has_") || low.includes("enabled")) return "tinyint(1)";
                        if (low.includes("password")) return "varchar(255)";
                        if (low.includes("price") || low.includes("amount") || low.includes("total")) return "decimal(10,2)";
                        if (low.includes("status")) return "varchar(50)";
                        return "varchar(191)";
                      };

                      return (
                        <g
                          key={table.name}
                          transform={`translate(${pos.x}, ${pos.y})`}
                          onPointerDown={(event) => handleTablePointerDown(table.name, event)}
                          style={{ cursor: draggingTable?.tableName === table.name ? "grabbing" : "grab" }}
                        >
                          <rect width={pos.width} height={boxHeight} rx={4} fill="#ffffff" stroke="#1f2937" strokeWidth="1" />
                          <rect width={pos.width} height={22} rx={4} fill="#dbeafe" />
                          <text x={10} y={15} fontSize="11" fontWeight="700" fill="#0f172a">{table.name}</text>
                          {displayColumns.map((column, index) => {
                            const isFk = fkColumns.has(column);
                            const colLow = column.toLowerCase();
                            const y = 30 + index * 17;
                            const icon = isFk ? "@" : colLow === "id" || colLow.endsWith("_id") ? "#" : "•";

                            return (
                              <g key={`${table.name}-${column}`}>
                                <text x={8} y={y + 9} fontSize="9" fill="#475569">{icon}</text>
                                <text x={18} y={y + 9} fontSize="9" fill={isFk ? "#1d4ed8" : "#334155"}>{column}</text>
                                <text x={pos.width - 52} y={y + 9} fontSize="8" fill="#475569">{inferColumnType(column)}</text>
                              </g>
                            );
                          })}
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-muted-foreground">
                    Không có quan hệ nào để hiển thị sau khi ẩn bảng.
                  </div>
                )}
              </div>
            </>
          )}

          {report.database.relations.length > 0 && (
            <div className="mt-6 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-cyan-900 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
              <p className="text-xs font-medium uppercase tracking-[0.12em]">Relationship graph</p>
              <ul className="mt-3 space-y-2">
                {report.database.relations.map((relation) => (
                  <li key={relation}>• {relation}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {activeTab === "quality" && (
        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">5. Template compliance</h2>
            <div className="mt-4 space-y-3">
              {assessment.templateChecklist.map((item) => (
                <div key={item.item} className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{item.item}</span>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${
                      item.status === "pass" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200" :
                      item.status === "warn" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200" :
                      "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200"
                    }`}>{item.status}</span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-cyan-200 bg-cyan-50 p-3 dark:border-cyan-900 dark:bg-cyan-950/20">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-cyan-700 dark:text-cyan-200">Evidence summary</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium text-foreground">Stack</p>
                  <p className="text-sm text-muted-foreground">{architectureFacts.stack}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Database</p>
                  <p className="text-sm text-muted-foreground">{architectureFacts.dbProvider}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Entry points</p>
                  <p className="text-sm text-muted-foreground">{architectureFacts.entryPoints.length > 0 ? architectureFacts.entryPoints.join(", ") : "Not detected"}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Module topology</p>
                  <p className="text-sm text-muted-foreground">{architectureFacts.moduleTopology.join(", ")}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">6. Security & architecture quality</h2>
            <div className="mt-4 space-y-4 text-sm">
              <div className="rounded-xl border bg-muted/30 p-3">
                <p className="font-medium">Architecture pattern</p>
                <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                  <li>Top-level structure: {report.structure.topLevel.join(", ") || "Không xác định"}</li>
                  <li>Module layout: {report.structure.modules.map(translateProjectModuleName).join(", ") || "Không xác định"}</li>
                  <li>Entry flow: {architectureFacts.entryPoints.length > 0 ? architectureFacts.entryPoints.join(" → ") : "Không xác định"}</li>
                </ul>
              </div>

              <div className="rounded-xl border bg-muted/30 p-3">
                <p className="font-medium">Request / data flow</p>
                <div className="mt-2 space-y-2 text-muted-foreground">
                  <p>UI entry → API route → service / core logic → database / storage → response</p>
                  <p>API samples: {architectureFacts.apiSamples.length > 0 ? architectureFacts.apiSamples.map((route) => route.path).slice(0, 5).join(", ") : "No API route detected"}</p>
                  <p>Persistence samples: {architectureFacts.persistenceSamples.length > 0 ? architectureFacts.persistenceSamples.map((table) => table.name).slice(0, 5).join(", ") : "No persistence model detected"}</p>
                </div>
              </div>

              <div className="rounded-xl border bg-muted/30 p-3">
                <p className="font-medium">Cảnh báo</p>
                <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                  {report.warnings.length === 0 ? <li>Không có cảnh báo nào.</li> : report.warnings.map((item) => <li key={item.code}>{item.message}</li>)}
                </ul>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
            <h2 className="text-lg font-semibold">7. Snapshot metrics</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>Files analyzed</span><span>{report.summary.totalFiles}</span></div>
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>Frameworks</span><span>{report.technology.frameworks.length}</span></div>
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>API routes</span><span>{report.api.routes.length}</span></div>
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>DB tables</span><span>{report.database.tables.length}</span></div>
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>Frontend pages</span><span>{report.api.frontendRoutes.length}</span></div>
              <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2"><span>Data provider</span><span>{report.database.provider || "Not detected"}</span></div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
