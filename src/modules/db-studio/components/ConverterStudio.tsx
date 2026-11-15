"use client";

import { useId, useMemo, useState } from "react";
import { Check, Copy, Download, FileCode2, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { DbStudioPage } from "./DbStudioPage";
import { toPrismaSchema, toSqlDdl, toTypeScriptTypes, toZodSchemas } from "../lib/schema-converter";
import { parsePrismaSchema, parseSqlDdl, SAMPLE_SCHEMAS } from "../lib/schema-parser";

type SourceType = "sql" | "prisma";
type TargetType = "prisma" | "sql_postgres" | "sql_mysql" | "sql_sqlite" | "typescript" | "zod";

export function ConverterStudio() {
  const [sourceType, setSourceType] = useState<SourceType>("sql");
  const [targetType, setTargetType] = useState<TargetType>("prisma");
  const [input, setInput] = useState(SAMPLE_SCHEMAS.ecommerce);
  const [copied, setCopied] = useState(false);
  const rawId = useId();

  // Convert schema
  const result = useMemo(() => {
    if (!input.trim()) return { output: "" };
    try {
      const model = sourceType === "prisma" ? parsePrismaSchema(input) : parseSqlDdl(input);
      if (!model.tables.length) {
        return { output: "// Không tìm thấy bảng nào trong schema đầu vào. Hãy kiểm tra lại cú pháp." };
      }

      switch (targetType) {
        case "prisma":
          return { output: toPrismaSchema(model) };
        case "sql_postgres":
          return { output: toSqlDdl(model, "postgres") };
        case "sql_mysql":
          return { output: toSqlDdl(model, "mysql") };
        case "sql_sqlite":
          return { output: toSqlDdl(model, "sqlite") };
        case "typescript":
          return { output: toTypeScriptTypes(model) };
        case "zod":
          return { output: toZodSchemas(model) };
      }
    } catch (e) {
      return { output: `// Lỗi chuyển đổi: ${e instanceof Error ? e.message : "Cú pháp không hợp lệ"}` };
    }
  }, [input, sourceType, targetType]);

  const copyOutput = async () => {
    if (!result.output) return;
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadOutput = () => {
    if (!result.output) return;
    const ext = targetType === "prisma" ? "prisma" : targetType.startsWith("sql") ? "sql" : "ts";
    const blob = new Blob([result.output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schema.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadSample = (key: keyof typeof SAMPLE_SCHEMAS) => {
    setSourceType("sql");
    setInput(SAMPLE_SCHEMAS[key]);
  };

  return (
    <DbStudioPage
      title="Chuyển đổi Schema đa nền tảng"
      description="Chuyển đổi liền mạch giữa SQL DDL, Prisma Schema, TypeScript Interfaces và Zod Validation Schemas chỉ trong 1 click."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Source Panel */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex items-center gap-2">
              <label htmlFor={`${rawId}-src`} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Đầu vào (Source):</label>
              <Select
                id={`${rawId}-src`}
                value={sourceType}
                onChange={(e) => {
                  const val = e.target.value as SourceType;
                  setSourceType(val);
                  if (val === "prisma" && targetType === "prisma") setTargetType("sql_postgres");
                  if (val === "sql" && targetType.startsWith("sql")) setTargetType("prisma");
                }}
                className="h-8 py-0 text-xs font-medium"
              >
                <option value="sql">SQL DDL (CREATE TABLE)</option>
                <option value="prisma">Prisma Schema</option>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => loadSample("ecommerce")}>
                <Sparkles className="size-3.5" /> Mẫu E-Com
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setInput("")}>
                <Trash2 className="size-3.5" /> Xoá
              </Button>
            </div>
          </div>

          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Dán mã ${sourceType.toUpperCase()} vào đây...`}
            className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[380px]"
            spellCheck={false}
          />

          <div className="text-xs text-muted-foreground pt-1">
            <span>{input.length} ký tự · {input.split("\n").length} dòng</span>
          </div>
        </div>

        {/* Target Panel */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex items-center gap-2">
              <label htmlFor={`${rawId}-tgt`} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Đích (Target):</label>
              <Select
                id={`${rawId}-tgt`}
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as TargetType)}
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
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={copyOutput} disabled={!result.output}>
                {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                {copied ? "Đã chép" : "Sao chép"}
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={downloadOutput} disabled={!result.output}>
                <Download className="size-3.5" /> Tải về
              </Button>
            </div>
          </div>

          <Textarea
            readOnly
            value={result.output}
            placeholder="Kết quả chuyển đổi schema sẽ hiển thị ở đây..."
            className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[380px] bg-muted/20"
            spellCheck={false}
          />

          <div className="text-xs text-muted-foreground pt-1">
            <span>{result.output.length} ký tự · {result.output.split("\n").length} dòng</span>
          </div>
        </div>
      </div>
    </DbStudioPage>
  );
}
