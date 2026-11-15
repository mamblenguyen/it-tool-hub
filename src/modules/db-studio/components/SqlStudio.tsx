"use client";

import { useId, useMemo, useState } from "react";
import { Check, Copy, Download, Play, Sparkles, Terminal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DbStudioPage } from "./DbStudioPage";
import { formatSql } from "@/modules/dev-studio/lib/formatter";

const SQL_SAMPLES = [
  {
    name: "Complex SELECT & JOIN",
    sql: `select u.id as user_id, u.full_name, count(o.id) as total_orders, coalesce(sum(o.total_amount), 0) as total_spent, max(o.created_at) as last_order_date from users u inner join orders o on u.id = o.user_id left join order_items oi on o.id = oi.order_id where u.status = 'ACTIVE' and o.created_at >= '2026-01-01 00:00:00' group by u.id, u.full_name having count(o.id) >= 3 order by total_spent desc, u.full_name asc limit 50 offset 0;`,
  },
  {
    name: "INSERT with Subquery",
    sql: `insert into audit_logs (user_id, action, entity_type, entity_id, created_at) select u.id, 'user.promoted', 'User', u.id, current_timestamp from users u where u.role = 'SUPER_ADMIN' and not exists (select 1 from audit_logs a where a.user_id = u.id and a.action = 'user.promoted');`,
  },
  {
    name: "CTE WITH & Window Function",
    sql: `with monthly_sales as (select date_trunc('month', created_at) as sale_month, sum(total_amount) as revenue from orders where status = 'COMPLETED' group by date_trunc('month', created_at)) select sale_month, revenue, lag(revenue, 1) over (order by sale_month) as prev_month_revenue, round(((revenue - lag(revenue, 1) over (order by sale_month)) / nullif(lag(revenue, 1) over (order by sale_month), 0)) * 100, 2) as growth_percentage from monthly_sales order by sale_month desc;`,
  },
];

export function SqlStudio() {
  const [input, setInput] = useState(SQL_SAMPLES[0].sql);
  const [uppercase, setUppercase] = useState(true);
  const [mode, setMode] = useState<"format" | "minify" | "parameterize">("format");
  const [paramStyle, setParamStyle] = useState<"dollar" | "question">("dollar");
  const [copied, setCopied] = useState(false);
  const rawId = useId();

  // Process output
  const result = useMemo(() => {
    if (!input.trim()) return { output: "" };

    if (mode === "minify") {
      return { output: input.replace(/\s+/g, " ").trim() };
    }

    if (mode === "parameterize") {
      // Find quoted strings and standalone numbers
      let paramIndex = 1;
      const paramsList: string[] = [];
      const parameterized = input.replace(/'(?:[^'\\]|\\.)*'|\b\d+(?:\.\d+)?\b/g, (m) => {
        // Skip SQL keywords / numbers in standard clauses
        paramsList.push(m);
        const placeholder = paramStyle === "dollar" ? `$${paramIndex++}` : "?";
        return placeholder;
      });

      const paramsJson = JSON.stringify(paramsList, null, 2);
      return {
        output: `-- Câu lệnh đã tham số hoá (${paramStyle === "dollar" ? "PostgreSQL $1, $2" : "MySQL/SQLite ?"}):\n${formatSql(parameterized, uppercase)}\n\n-- Mảng tham số trích xuất:\n${paramsJson}`,
      };
    }

    return { output: formatSql(input, uppercase) };
  }, [input, mode, uppercase, paramStyle]);

  const copyOutput = async () => {
    if (!result.output) return;
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadSql = () => {
    if (!result.output) return;
    const blob = new Blob([result.output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "formatted-query.sql";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DbStudioPage
      title="SQL Formatter &amp; Query Prettifier"
      description="Làm đẹp, chuẩn hoá các mệnh đề (SELECT, FROM, JOIN, WHERE, GROUP BY, CTE) và tự động tham số hoá câu lệnh Prepared Statement."
    >
      <div className="space-y-4">
        {/* Samples Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-emerald-600" />
            <span className="text-xs font-semibold text-muted-foreground">Câu truy vấn mẫu:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SQL_SAMPLES.map((s) => (
              <Button
                key={s.name}
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setInput(s.sql)}
              >
                {s.name}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Input Panel */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold">Câu lệnh SQL đầu vào (Raw SQL):</span>
              <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setInput("")}>
                <Trash2 className="size-3.5" /> Xoá
              </Button>
            </div>
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Dán câu lệnh SQL vào đây..."
              className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[360px]"
              spellCheck={false}
            />
            <div className="text-xs text-muted-foreground pt-1">
              <span>{input.length} ký tự · {input.split("\n").length} dòng</span>
            </div>
          </div>

          {/* Output Panel */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as typeof mode)}
                  className="h-8 py-0 text-xs font-medium"
                >
                  <option value="format">Làm đẹp SQL (Format)</option>
                  <option value="minify">Nén 1 dòng (Minify)</option>
                  <option value="parameterize">Tham số hoá (Prepared Statement)</option>
                </Select>

                {mode === "format" && (
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={uppercase}
                      onChange={(e) => setUppercase(e.target.checked)}
                      className="size-3.5 rounded accent-emerald-600"
                    />
                    Từ khóa VIẾT HOA
                  </label>
                )}

                {mode === "parameterize" && (
                  <Select
                    value={paramStyle}
                    onChange={(e) => setParamStyle(e.target.value as typeof paramStyle)}
                    className="h-8 py-0 text-xs font-medium"
                  >
                    <option value="dollar">PostgreSQL ($1, $2)</option>
                    <option value="question">MySQL / SQLite (?)</option>
                  </Select>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={copyOutput} disabled={!result.output}>
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  {copied ? "Đã chép" : "Sao chép"}
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={downloadSql} disabled={!result.output}>
                  <Download className="size-3.5" /> Tải .sql
                </Button>
              </div>
            </div>

            <Textarea
              readOnly
              value={result.output}
              placeholder="Kết quả sau khi làm đẹp sẽ hiển thị ở đây..."
              className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[360px] bg-muted/20"
              spellCheck={false}
            />

            <div className="text-xs text-muted-foreground pt-1">
              <span>{result.output.length} ký tự · {result.output.split("\n").length} dòng</span>
            </div>
          </div>
        </div>
      </div>
    </DbStudioPage>
  );
}
