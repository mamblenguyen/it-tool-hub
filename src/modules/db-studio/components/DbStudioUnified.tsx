"use client";

import { useCallback, useId, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  Network,
  Plus,
  RefreshCw,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";

import { toMermaidErd } from "../lib/erd-layout";
import { ErdCanvas } from "./ErdCanvas";
import { parseLaravelMigrations } from "../lib/laravel-parser";
import { detectSchemaFormat, parsePrismaSchema, parseSqlDdl, SAMPLE_SCHEMAS } from "../lib/schema-parser";
import { toPrismaSchema, toSqlDdl, toTypeScriptTypes, toZodSchemas } from "../lib/schema-converter";
import {
  autoDetectFieldSpec,
  exportAsCsv,
  exportAsJson,
  exportAsMarkdown,
  exportAsSqlInsert,
  formatCell,
  generateMockRows,
  generateRelationalMockData,
  MOCK_FIELD_GROUPS,
} from "../lib/mock-generator";
import { formatSql } from "@/modules/dev-studio/lib/formatter";
import type { MockFieldSpec, MockFieldType, SchemaModel } from "../lib/types";

/* ─── Collapsible Section Wrapper ─── */
function Section({
  id,
  title,
  icon: Icon,
  badge,
  defaultOpen = true,
  children,
  actions,
}: {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="rounded-xl border bg-card shadow-xs">
      {/* Header: the toggle and the action buttons are siblings — a <button> must not contain other buttons */}
      <div className="flex w-full items-center gap-2 rounded-t-xl pr-3 transition-colors hover:bg-muted/30">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 py-3.5 pl-5 text-left"
        >
          <Icon className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold text-sm">{title}</span>
          {badge}
        </button>
        {actions && open && <div className="shrink-0">{actions}</div>}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={open ? `Thu gọn ${title}` : `Mở rộng ${title}`}
          className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
        >
          {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
      </div>
      {open && (
        <div id={`${id}-body`} className="border-t px-5 pb-5 pt-4 space-y-4">
          {children}
        </div>
      )}
    </section>
  );
}

/* ─── Copy / Download helpers ─── */
function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);
  return { copied, copy };
}

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ═══════════════════════════════════════════════════════════════
   MAIN UNIFIED COMPONENT
   ═══════════════════════════════════════════════════════════════ */
export function DbStudioUnified() {
  /* ── Shared Schema Input State ── */
  const [schemaText, setSchemaText] = useState(SAMPLE_SCHEMAS.ecommerce);
  const [schemaFormat, setSchemaFormat] = useState<"sql" | "prisma" | "laravel">("sql");
  const rawId = useId();

  /* ── Parse the schema once, share everywhere ── */
  const model: SchemaModel = useMemo(() => {
    try {
      if (schemaFormat === "prisma") return parsePrismaSchema(schemaText);
      if (schemaFormat === "laravel") return parseLaravelMigrations(schemaText);
      return parseSqlDdl(schemaText);
    } catch {
      return { tables: [], relations: [] };
    }
  }, [schemaText, schemaFormat]);

  /* ── ERD ── */
  const erdCopyHelper = useCopy();

  /* ── Schema Converter State ── */
  type ConvertTarget = "prisma" | "sql_postgres" | "sql_mysql" | "sql_sqlite" | "typescript" | "zod";
  const [convertTarget, setConvertTarget] = useState<ConvertTarget>("prisma");
  const converterCopy = useCopy();

  const convertedOutput = useMemo(() => {
    if (!model.tables.length) return "// Không tìm thấy bảng nào. Nhập schema ở phần đầu trang.";
    try {
      switch (convertTarget) {
        case "prisma":
          return toPrismaSchema(model);
        case "sql_postgres":
          return toSqlDdl(model, "postgres");
        case "sql_mysql":
          return toSqlDdl(model, "mysql");
        case "sql_sqlite":
          return toSqlDdl(model, "sqlite");
        case "typescript":
          return toTypeScriptTypes(model);
        case "zod":
          return toZodSchemas(model);
      }
    } catch (e) {
      return `// Lỗi: ${e instanceof Error ? e.message : "Không thể chuyển đổi."}`;
    }
  }, [model, convertTarget]);

  /* ── Mock Data State ── */
  const [mockTable, setMockTable] = useState("");
  const [mockFields, setMockFields] = useState<MockFieldSpec[]>([]);
  const [mockRowCount, setMockRowCount] = useState(20);
  const [mockFormat, setMockFormat] = useState<"sql" | "json" | "csv" | "markdown">("sql");
  const [mockVersion, setMockVersion] = useState(0);
  const [mockMode, setMockMode] = useState<"single" | "all-fk">("single");
  const mockCopy = useCopy();

  // Select a table for mock generation
  const selectMockTable = useCallback(
    (tableName: string) => {
      const tbl = model.tables.find((t) => t.name === tableName);
      if (!tbl) return;
      setMockTable(tbl.name);
      setMockFields(autoDetectFieldSpec(tbl, model));
      setMockMode("single");
    },
    [model]
  );

  // Re-detect the column specs when the schema changes (new columns / types / enums)
  const [mockModel, setMockModel] = useState(model);
  if (mockModel !== model) {
    setMockModel(model);
    if (mockTable) {
      const tbl = model.tables.find((t) => t.name === mockTable);
      if (tbl) {
        setMockFields(autoDetectFieldSpec(tbl, model));
      } else {
        setMockTable("");
        setMockFields([]);
      }
    }
  }

  const mockRows = useMemo(() => {
    if (!mockFields.length) return [];
    return generateMockRows(mockFields, mockRowCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockFields, mockRowCount, mockVersion]);

  const mockOutputText = useMemo(() => {
    if (mockMode === "all-fk") {
      return generateAllTablesWithFk(model, mockRowCount, mockFormat);
    }
    if (!mockRows.length) return "";
    switch (mockFormat) {
      case "sql":
        return exportAsSqlInsert(mockTable || "mock_table", mockFields, mockRows);
      case "json":
        return exportAsJson(mockRows);
      case "csv":
        return exportAsCsv(mockFields, mockRows);
      case "markdown":
        return exportAsMarkdown(mockFields, mockRows);
    }
    // mockVersion forces "Sinh lại" to regenerate the relational output too
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockMode, model, mockFormat, mockRowCount, mockTable, mockFields, mockRows, mockVersion]);

  /* ── SQL Formatter State ── */
  const [sqlInput, setSqlInput] = useState("");
  const [sqlUppercase, setSqlUppercase] = useState(true);
  const [sqlMode, setSqlMode] = useState<"format" | "minify">("format");
  const sqlCopy = useCopy();

  const sqlOutput = useMemo(() => {
    if (!sqlInput.trim()) return "";
    if (sqlMode === "minify") return sqlInput.replace(/\s+/g, " ").trim();
    return formatSql(sqlInput, sqlUppercase);
  }, [sqlInput, sqlMode, sqlUppercase]);

  /* ── Schema text input (auto-detects SQL vs Prisma) ── */
  const applySchemaText = (text: string) => {
    setSchemaText(text);
    if (text.trim()) setSchemaFormat(detectSchemaFormat(text));
  };

  // Open files or a whole folder (.sql / .prisma / Laravel migration .php). Files are read in
  // name order so Laravel migrations (timestamp-prefixed) are applied chronologically.
  const [importInfo, setImportInfo] = useState("");
  const openSchemaFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = [...files]
      .filter((f) => /\.(sql|prisma|php|ddl|txt)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!picked.length) {
      setImportInfo("Không tìm thấy file .sql / .prisma / .php nào.");
      return;
    }
    const texts = await Promise.all(picked.map((f) => f.text()));
    applySchemaText(texts.join("\n\n"));
    setImportInfo(`Đã đọc ${picked.length} file.`);
    setMockTable("");
    setMockFields([]);
  };

  /* ── Load Preset ── */
  const loadPreset = (key: keyof typeof SAMPLE_SCHEMAS) => {
    setSchemaFormat("sql");
    setSchemaText(SAMPLE_SCHEMAS[key]);
    setMockTable("");
    setMockFields([]);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 space-y-6">
      {/* ═══ Header ═══ */}
      <header className="flex flex-col gap-4 border-b pb-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Database className="size-6" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Database & Schema Studio</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhập schema SQL/Prisma một lần → tự động sinh ERD, chuyển đổi schema, mock data và format SQL.
          </p>
        </div>
      </header>

      {/* ═══ 1. SCHEMA INPUT ═══ */}
      <Section
        id="schema-input"
        title="Nhập Schema (SQL DDL / Prisma / Laravel)"
        icon={Database}
        badge={
          model.tables.length > 0 ? (
            <Badge tone="green">{model.tables.length} bảng · {model.relations.length} quan hệ</Badge>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <label htmlFor={`${rawId}-fmt`} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Định dạng:
            </label>
            <Select
              id={`${rawId}-fmt`}
              value={schemaFormat}
              onChange={(e) => setSchemaFormat(e.target.value as typeof schemaFormat)}
              className="h-8 py-0 text-xs font-medium"
            >
              <option value="sql">SQL DDL (CREATE TABLE)</option>
              <option value="prisma">Prisma Schema (schema.prisma)</option>
              <option value="laravel">Laravel Migrations (.php)</option>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground mr-1">Tải mẫu:</span>
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => loadPreset("ecommerce")}>
              <Sparkles className="size-3.5 mr-1" /> E-Commerce
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => loadPreset("blog")}>
              Blog & Diễn đàn
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => loadPreset("tasks")}>
              Quản lý Công việc
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild>
              <label className="cursor-pointer">
                <FolderOpen className="size-3.5 mr-1" /> Mở file
                <input
                  type="file"
                  accept=".sql,.prisma,.php,.txt,.ddl"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void openSchemaFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild>
              <label className="cursor-pointer" title="Chọn thư mục database/migrations hoặc prisma/schema">
                <FolderOpen className="size-3.5 mr-1" /> Mở thư mục
                <input
                  type="file"
                  multiple
                  className="hidden"
                  {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                  onChange={(e) => {
                    void openSchemaFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setSchemaText("")}>
              <Trash2 className="size-3.5 mr-1" /> Xoá
            </Button>
          </div>
        </div>

        <details className="group rounded-lg border bg-muted/20 text-xs">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 font-medium text-muted-foreground hover:text-foreground">
            <HelpCircle className="size-3.5" />
            Lấy schema từ dự án có sẵn (Laravel, Django, Rails, TypeORM…)
          </summary>
          <div className="space-y-3 border-t px-3 py-3 text-muted-foreground">
            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Laravel — cách nhanh nhất (không cần database)</p>
              <p>
                Bấm <span className="font-semibold text-foreground">Mở thư mục</span> và chọn thư mục{" "}
                <code className="font-mono">database/migrations</code> của dự án. Công cụ đọc trực tiếp các file migration theo thứ tự
                thời gian (kể cả các migration thêm / sửa / xoá cột sau này) — không cần PHP, MySQL hay chạy{" "}
                <code className="font-mono">migrate</code>.
              </p>
            </div>
            <p>
              Ngoài ra công cụ đọc được câu lệnh <code className="font-mono">CREATE TABLE</code> (MySQL, PostgreSQL, SQLite — kể cả
              file dump đầy đủ) và <code className="font-mono">schema.prisma</code>. Nếu migration dùng cú pháp đặc biệt mà công cụ
              chưa đọc được, có thể xuất cấu trúc từ database thật:
            </p>
            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Laravel (từ database)</p>
              <pre className="overflow-x-auto rounded-md bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-slate-200">{`php artisan migrate
php artisan schema:dump
# → database/schema/mysql-schema.sql  (hoặc pgsql-schema.sql / sqlite-schema.sql)`}</pre>
              <p>
                Không dùng <code className="font-mono">--prune</code> (lệnh đó xoá các file migration). Lệnh{" "}
                <code className="font-mono">schema:dump</code> cần có <code className="font-mono">mysqldump</code> /{" "}
                <code className="font-mono">pg_dump</code> trên máy; nếu không có, dùng trực tiếp các lệnh bên dưới.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Xuất trực tiếp từ database (mọi framework)</p>
              <pre className="overflow-x-auto rounded-md bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-slate-200">{`# MySQL / MariaDB
mysqldump -u root -p --no-data ten_database > schema.sql
# PostgreSQL
pg_dump --schema-only -d ten_database > schema.sql
# SQLite
sqlite3 database.sqlite .schema > schema.sql
# Prisma (đọc ngược từ database)
npx prisma db pull`}</pre>
            </div>
            <p>
              Sau đó bấm <span className="font-semibold text-foreground">Mở file</span> (chọn được nhiều file, ví dụ các file trong{" "}
              <code className="font-mono">prisma/schema/</code>) hoặc dán nội dung vào ô bên dưới. Định dạng SQL / Prisma / Laravel
              được tự nhận diện.
            </p>
          </div>
        </details>

        <Textarea
          value={schemaText}
          onChange={(e) => applySchemaText(e.target.value)}
          placeholder="Dán câu lệnh CREATE TABLE hoặc schema.prisma vào đây..."
          className="font-mono text-xs leading-relaxed min-h-[180px] resize-y"
          spellCheck={false}
        />
        <div className="text-xs text-muted-foreground">
          {importInfo ? <span className="mr-2 font-medium text-emerald-600 dark:text-emerald-400">{importInfo}</span> : null}
          {schemaText.length.toLocaleString()} ký tự · {schemaText.split("\n").length} dòng
        </div>
      </Section>

      {/* ═══ 2. ERD DIAGRAM ═══ */}
      <Section
        id="erd-diagram"
        title="Sơ đồ quan hệ thực thể (ERD)"
        icon={Network}
        badge={
          <>
            <Badge tone="green">{model.tables.length} bảng</Badge>
            <Badge tone="purple">{model.relations.length} quan hệ</Badge>
          </>
        }
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => erdCopyHelper.copy(toMermaidErd(model))}
            >
              <Copy className="size-3 mr-1" />
              {erdCopyHelper.copied ? "Đã chép" : "Mermaid"}
            </Button>
          </div>
        }
      >
        {model.tables.length === 0 ? (
          <div className="text-center text-sm text-muted-foreground py-10">
            Nhập schema ở phần trên để hiển thị sơ đồ ERD.
          </div>
        ) : (
          <ErdCanvas model={model} />
        )}
      </Section>

      {/* ═══ 3. SCHEMA CONVERTER ═══ */}
      <Section id="schema-converter" title="Chuyển đổi Schema" icon={FileCode2}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Xuất ra:</label>
            <Select
              value={convertTarget}
              onChange={(e) => setConvertTarget(e.target.value as ConvertTarget)}
              className="h-8 py-0 text-xs font-medium"
            >
              <option value="prisma">Prisma Schema (.prisma)</option>
              <option value="sql_postgres">SQL DDL (PostgreSQL)</option>
              <option value="sql_mysql">SQL DDL (MySQL)</option>
              <option value="sql_sqlite">SQL DDL (SQLite)</option>
              <option value="typescript">TypeScript Interfaces (.ts)</option>
              <option value="zod">Zod Validation Schemas (.ts)</option>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => converterCopy.copy(convertedOutput)}
              disabled={!convertedOutput}
            >
              {converterCopy.copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              <span className="ml-1">{converterCopy.copied ? "Đã chép" : "Sao chép"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                const ext = convertTarget === "prisma" ? "prisma" : convertTarget.startsWith("sql") ? "sql" : "ts";
                downloadText(convertedOutput, `schema.${ext}`);
              }}
              disabled={!convertedOutput}
            >
              <Download className="size-3.5 mr-1" /> Tải về
            </Button>
          </div>
        </div>

        <Textarea
          readOnly
          value={convertedOutput}
          placeholder="Kết quả chuyển đổi sẽ hiển thị ở đây..."
          className="font-mono text-xs leading-relaxed min-h-[260px] resize-y bg-muted/20"
          spellCheck={false}
        />
        <div className="text-xs text-muted-foreground">
          {convertedOutput.length.toLocaleString()} ký tự · {convertedOutput.split("\n").length} dòng
        </div>
      </Section>

      {/* ═══ 4. MOCK DATA GENERATOR ═══ */}
      <Section
        id="mock-data"
        title="Sinh dữ liệu mẫu (Mock Data)"
        icon={FileSpreadsheet}
        actions={
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setMockVersion((v) => v + 1)}
          >
            <RefreshCw className="size-3 mr-1" /> Sinh lại
          </Button>
        }
      >
        {/* Table selector */}
        {model.tables.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Chọn bảng:</span>
              {model.tables.map((t) => (
                <Button
                  key={t.name}
                  size="sm"
                  variant={mockTable === t.name && mockMode === "single" ? "default" : "outline"}
                  className="h-7 text-xs font-mono"
                  onClick={() => selectMockTable(t.name)}
                >
                  {t.name} ({t.columns.length})
                </Button>
              ))}
              <Button
                size="sm"
                variant={mockMode === "all-fk" ? "default" : "outline"}
                className="h-7 text-xs font-semibold"
                onClick={() => setMockMode("all-fk")}
              >
                🔗 Tất cả bảng (theo FK)
              </Button>
            </div>

            {/* Controls row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-muted-foreground">Số dòng:</label>
                  <Select
                    value={String(mockRowCount)}
                    onChange={(e) => setMockRowCount(Number(e.target.value))}
                    className="h-8 py-0 text-xs w-24 font-medium"
                  >
                    <option value="5">5 dòng</option>
                    <option value="10">10 dòng</option>
                    <option value="20">20 dòng</option>
                    <option value="50">50 dòng</option>
                    <option value="100">100 dòng</option>
                    <option value="250">250 dòng</option>
                  </Select>
                </div>

                <Select
                  value={mockFormat}
                  onChange={(e) => setMockFormat(e.target.value as typeof mockFormat)}
                  className="h-8 py-0 text-xs font-medium w-32"
                >
                  <option value="sql">SQL INSERT</option>
                  <option value="json">JSON Array</option>
                  <option value="csv">CSV File</option>
                  <option value="markdown">Markdown Table</option>
                </Select>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => mockCopy.copy(mockOutputText)}
                  disabled={!mockOutputText}
                >
                  {mockCopy.copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  <span className="ml-1">{mockCopy.copied ? "Đã chép" : "Sao chép"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    const ext = mockFormat === "markdown" ? "md" : mockFormat;
                    downloadText(mockOutputText, `mock-data.${ext}`);
                  }}
                  disabled={!mockOutputText}
                >
                  <Download className="size-3.5 mr-1" /> Tải file
                </Button>
              </div>
            </div>

            {/* Field editor for single table mode */}
            {mockMode === "single" && mockFields.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Cấu trúc cột — {mockTable} ({mockFields.length} cột)
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-xs"
                    onClick={() => setMockFields([...mockFields, { name: `col_${mockFields.length + 1}`, type: "word" }])}
                  >
                    <Plus className="size-3 mr-0.5" /> Thêm cột
                  </Button>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {mockFields.map((f, idx) => (
                    <div key={idx} className="flex items-center gap-1 p-1.5 rounded-lg border bg-muted/20">
                      <Input
                        type="text"
                        value={f.name}
                        onChange={(e) => {
                          const next = [...mockFields];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setMockFields(next);
                        }}
                        className="h-7 font-mono text-xs w-24"
                      />
                      <Select
                        value={f.type}
                        onChange={(e) => {
                          const next = [...mockFields];
                          const type = e.target.value as MockFieldType;
                          // Enum options only make sense for enum-like generators
                          const keepOptions = type === "enum" || type === "status" || type === "role";
                          next[idx] = { ...next[idx], type, options: keepOptions ? next[idx].options : undefined };
                          setMockFields(next);
                        }}
                        className="h-7 py-0 text-xs flex-1"
                      >
                        {MOCK_FIELD_GROUPS.map((g) => (
                          <optgroup key={g.group} label={g.group}>
                            {g.types.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                      <label
                        className="flex shrink-0 cursor-pointer items-center gap-0.5 text-[10px] font-medium text-muted-foreground"
                        title="Cho phép NULL (~20% số dòng)"
                      >
                        <input
                          type="checkbox"
                          className="size-3 accent-emerald-600"
                          checked={!!f.nullable}
                          onChange={(e) => {
                            const next = [...mockFields];
                            next[idx] = { ...next[idx], nullable: e.target.checked };
                            setMockFields(next);
                          }}
                        />
                        NULL
                      </label>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1 text-muted-foreground hover:text-destructive"
                        onClick={() => setMockFields(mockFields.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Output preview */}
            <Textarea
              readOnly
              value={mockOutputText}
              placeholder={mockMode === "single" && !mockTable ? "Chọn một bảng ở trên để sinh dữ liệu..." : "Đang sinh dữ liệu..."}
              className="font-mono text-xs leading-relaxed min-h-[200px] resize-y bg-muted/20"
              spellCheck={false}
            />

            {/* Table preview for single mode */}
            {mockMode === "single" && mockRows.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <FileSpreadsheet className="size-4 text-emerald-600" /> Xem trước bảng dữ liệu
                </span>
                <div className="overflow-x-auto max-h-72 rounded-lg border">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-muted text-muted-foreground font-semibold sticky top-0 border-b">
                      <tr>
                        <th className="p-2 border-r w-12 text-center">#</th>
                        {mockFields.map((f) => (
                          <th key={f.name} className="p-2 border-r font-mono">
                            {f.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono">
                      {mockRows.slice(0, 15).map((row, ri) => (
                        <tr key={ri} className="hover:bg-muted/40">
                          <td className="p-2 border-r text-center text-muted-foreground">{ri + 1}</td>
                          {mockFields.map((f) => (
                            <td key={f.name} className="p-2 border-r truncate max-w-xs">
                              {row[f.name] === null ? (
                                <span className="italic text-muted-foreground">NULL</span>
                              ) : (
                                formatCell(row[f.name])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {mockRows.length > 15 && (
                  <p className="text-xs text-muted-foreground text-center">
                    Hiển thị 15/{mockRows.length} dòng.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="text-center text-sm text-muted-foreground py-8">
            Nhập schema ở phần đầu trang để sinh mock data.
          </div>
        )}
      </Section>

      {/* ═══ 5. SQL FORMATTER ═══ */}
      <Section id="sql-formatter" title="SQL Formatter & Editor" icon={Terminal}>
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">SQL đầu vào (Raw)</span>
              <Button size="sm" variant="ghost" className="h-6 text-xs text-muted-foreground" onClick={() => setSqlInput("")}>
                <Trash2 className="size-3 mr-0.5" /> Xoá
              </Button>
            </div>
            <Textarea
              value={sqlInput}
              onChange={(e) => setSqlInput(e.target.value)}
              placeholder="Dán câu lệnh SQL vào đây..."
              className="font-mono text-xs leading-relaxed resize-y min-h-[200px]"
              spellCheck={false}
            />
          </div>

          {/* Output */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Select
                  value={sqlMode}
                  onChange={(e) => setSqlMode(e.target.value as typeof sqlMode)}
                  className="h-7 py-0 text-xs font-medium"
                >
                  <option value="format">Làm đẹp</option>
                  <option value="minify">Nén 1 dòng</option>
                </Select>
                {sqlMode === "format" && (
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sqlUppercase}
                      onChange={(e) => setSqlUppercase(e.target.checked)}
                      className="size-3.5 rounded accent-emerald-600"
                    />
                    VIẾT HOA
                  </label>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => sqlCopy.copy(sqlOutput)}
                  disabled={!sqlOutput}
                >
                  {sqlCopy.copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  <span className="ml-1">{sqlCopy.copied ? "Đã chép" : "Sao chép"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => downloadText(sqlOutput, "formatted.sql")}
                  disabled={!sqlOutput}
                >
                  <Download className="size-3.5 mr-1" /> .sql
                </Button>
              </div>
            </div>
            <Textarea
              readOnly
              value={sqlOutput}
              placeholder="Kết quả format SQL..."
              className="font-mono text-xs leading-relaxed resize-y min-h-[200px] bg-muted/20"
              spellCheck={false}
            />
          </div>
        </div>
      </Section>
    </main>
  );
}

/* ═══════════════════════════════════════════════════════════════
   HELPER: Generate mock data for ALL tables respecting FK order
   ═══════════════════════════════════════════════════════════════ */
function generateAllTablesWithFk(model: SchemaModel, rowCount: number, format: "sql" | "json" | "csv" | "markdown"): string {
  if (!model.tables.length) return "";
  return generateRelationalMockData(model, rowCount)
    .map(({ table, specs, rows }) => {
      switch (format) {
        case "sql":
          return `-- Bảng: ${table}\n${exportAsSqlInsert(table, specs, rows)}`;
        case "json":
          return `// Bảng: ${table}\n${exportAsJson(rows)}`;
        case "csv":
          return `# Bảng: ${table}\n${exportAsCsv(specs, rows)}`;
        case "markdown":
          return `## Bảng: ${table}\n\n${exportAsMarkdown(specs, rows)}`;
      }
    })
    .join("\n\n");
}
