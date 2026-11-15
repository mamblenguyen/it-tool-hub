"use client";

import { useId, useMemo, useState } from "react";
import { Check, Copy, Database, Download, FileSpreadsheet, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DbStudioPage } from "./DbStudioPage";
import { autoDetectFieldSpec, exportAsCsv, exportAsJson, exportAsMarkdown, exportAsSqlInsert, formatCell, generateMockRows, MOCK_FIELD_TYPES } from "../lib/mock-generator";
import { parsePrismaSchema, parseSqlDdl, SAMPLE_SCHEMAS } from "../lib/schema-parser";
import type { MockFieldSpec, MockFieldType } from "../lib/types";

const FIELD_TYPES = MOCK_FIELD_TYPES;

export function MockDataStudio() {
  const [fields, setFields] = useState<MockFieldSpec[]>([
    { name: "id", type: "id" },
    { name: "full_name", type: "name_vi" },
    { name: "email", type: "email" },
    { name: "phone", type: "phone_vn" },
    { name: "province", type: "province_vn" },
    { name: "status", type: "status" },
  ]);
  const [rowCount, setRowCount] = useState(20);
  const [tableName, setTableName] = useState("users");
  const [format, setFormat] = useState<"sql" | "json" | "csv" | "markdown">("sql");
  const [schemaInput, setSchemaInput] = useState(SAMPLE_SCHEMAS.ecommerce);
  const [showSchemaExtractor, setShowSchemaExtractor] = useState(false);
  const [copied, setCopied] = useState(false);
  const [version, setVersion] = useState(0);
  const rawId = useId();

  // Parse schema to get table list for auto-detection
  const parsedTables = useMemo(() => {
    try {
      return parseSqlDdl(schemaInput).tables;
    } catch {
      return [];
    }
  }, [schemaInput]);

  // Generate rows
  const rows = useMemo(() => {
    return generateMockRows(fields, rowCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, rowCount, version]);

  // Generate output text
  const outputText = useMemo(() => {
    switch (format) {
      case "sql":
        return exportAsSqlInsert(tableName, fields, rows);
      case "json":
        return exportAsJson(rows);
      case "csv":
        return exportAsCsv(fields, rows);
      case "markdown":
        return exportAsMarkdown(fields, rows);
    }
  }, [format, tableName, fields, rows]);

  const addField = () => {
    setFields([...fields, { name: `col_${fields.length + 1}`, type: "name_vi" }]);
  };

  const removeField = (index: number) => {
    setFields(fields.filter((_, i) => i !== index));
  };

  const updateField = (index: number, patch: Partial<MockFieldSpec>) => {
    const next = [...fields];
    next[index] = { ...next[index], ...patch };
    setFields(next);
  };

  const copyOutput = async () => {
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadFile = () => {
    const ext = format === "markdown" ? "md" : format;
    const blob = new Blob([outputText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mock-${tableName || "data"}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadFromParsedTable = (tblName: string) => {
    const tbl = parsedTables.find((t) => t.name === tblName);
    if (!tbl) return;
    setTableName(tbl.name);
    setFields(autoDetectFieldSpec(tbl));
    setShowSchemaExtractor(false);
  };

  return (
    <DbStudioPage
      title="Sinh dữ liệu giả lập (Mock Data Generator)"
      description="Tự động sinh hàng trăm đến hàng nghìn bản ghi dữ liệu mẫu chân thực (tên tiếng Việt, điện thoại, tỉnh thành, công ty, giá tiền...) để kiểm thử CSDL và viết seed."
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={() => setShowSchemaExtractor(!showSchemaExtractor)}
          >
            <Database className="size-3.5" />
            {showSchemaExtractor ? "Đóng đọc Schema" : "Tự động trích từ Schema SQL"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium"
            onClick={() => setVersion((v) => v + 1)}
          >
            <RefreshCw className="size-3.5" />
            Sinh lại dữ liệu
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Schema Extractor Drawer */}
        {showSchemaExtractor && (
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Dán câu lệnh CREATE TABLE để tự động nhận diện các cột:
            </span>
            <Textarea
              value={schemaInput}
              onChange={(e) => setSchemaInput(e.target.value)}
              placeholder="CREATE TABLE users (id SERIAL PRIMARY KEY, full_name VARCHAR(100), ...)"
              className="font-mono text-xs leading-relaxed min-h-[120px]"
              spellCheck={false}
            />
            {parsedTables.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t">
                <span className="text-xs text-muted-foreground">Chọn bảng muốn sinh dữ liệu:</span>
                {parsedTables.map((t) => (
                  <Button
                    key={t.name}
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs font-mono font-medium"
                    onClick={() => loadFromParsedTable(t.name)}
                  >
                    {t.name} ({t.columns.length} cols)
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Configuration Row */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Field Builder */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 lg:col-span-1 flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold">Cấu trúc các cột ({fields.length})</span>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={addField}>
                <Plus className="size-3.5" /> Thêm cột
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[420px] space-y-2 pr-1">
              {fields.map((f, idx) => (
                <div key={idx} className="flex items-center gap-1.5 p-2 rounded-lg border bg-muted/20">
                  <Input
                    type="text"
                    value={f.name}
                    onChange={(e) => updateField(idx, { name: e.target.value })}
                    placeholder="Tên cột"
                    className="h-8 font-mono text-xs w-28"
                  />
                  <Select
                    value={f.type}
                    onChange={(e) => updateField(idx, { type: e.target.value as MockFieldType })}
                    className="h-8 py-0 text-xs flex-1"
                  >
                    {FIELD_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-1.5 text-muted-foreground hover:text-destructive"
                    onClick={() => removeField(idx)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Generator Settings & Output Preview */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 lg:col-span-2 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor={`${rawId}-tbl`} className="text-xs text-muted-foreground">Tên bảng:</label>
                  <Input
                    id={`${rawId}-tbl`}
                    type="text"
                    value={tableName}
                    onChange={(e) => setTableName(e.target.value)}
                    className="h-8 w-28 font-mono text-xs"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <label htmlFor={`${rawId}-rows`} className="text-xs text-muted-foreground">Số dòng:</label>
                  <Select
                    id={`${rawId}-rows`}
                    value={String(rowCount)}
                    onChange={(e) => setRowCount(Number(e.target.value))}
                    className="h-8 py-0 text-xs w-24 font-medium"
                  >
                    <option value="10">10 dòng</option>
                    <option value="20">20 dòng</option>
                    <option value="50">50 dòng</option>
                    <option value="100">100 dòng</option>
                    <option value="250">250 dòng</option>
                    <option value="500">500 dòng</option>
                  </Select>
                </div>

                <Select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                  className="h-8 py-0 text-xs font-medium w-32"
                >
                  <option value="sql">SQL INSERT</option>
                  <option value="json">JSON Array</option>
                  <option value="csv">CSV File</option>
                  <option value="markdown">Markdown Table</option>
                </Select>
              </div>

              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={copyOutput}>
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  {copied ? "Đã chép" : "Sao chép"}
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={downloadFile}>
                  <Download className="size-3.5" /> Tải file
                </Button>
              </div>
            </div>

            <Textarea
              readOnly
              value={outputText}
              className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[320px] bg-muted/20"
              spellCheck={false}
            />

            <div className="text-xs text-muted-foreground pt-1 flex justify-between">
              <span>Đã sinh {rows.length} dòng dữ liệu ({outputText.length.toLocaleString()} ký tự)</span>
            </div>
          </div>
        </div>

        {/* Data Table Preview */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
          <span className="text-sm font-semibold flex items-center gap-1.5">
            <FileSpreadsheet className="size-4 text-emerald-600" /> Xem trước bảng dữ liệu (Table Preview)
          </span>

          <div className="overflow-x-auto max-h-72 rounded-lg border">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-muted text-muted-foreground font-semibold sticky top-0 border-b">
                <tr>
                  <th className="p-2 border-r w-12 text-center">#</th>
                  {fields.map((f) => (
                    <th key={f.name} className="p-2 border-r font-mono">
                      {f.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y font-mono">
                {rows.slice(0, 15).map((row, ri) => (
                  <tr key={ri} className="hover:bg-muted/40">
                    <td className="p-2 border-r text-center text-muted-foreground">{ri + 1}</td>
                    {fields.map((f) => (
                      <td key={f.name} className="p-2 border-r truncate max-w-xs">
                        {formatCell(row[f.name])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 15 && (
            <p className="text-xs text-muted-foreground text-center">
              Hiển thị 15 dòng đầu trong số {rows.length} dòng đã sinh.
            </p>
          )}
        </div>
      </div>
    </DbStudioPage>
  );
}
