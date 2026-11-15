"use client";

import { useId, useMemo, useState } from "react";
import { ArrowLeftRight, Check, Copy, Download, FileCode, Play, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Select, Textarea } from "@/components/ui/form";
import { DevStudioPage } from "./DevStudioPage";
import { formatJson, formatSql, formatXml, jsonToGo, jsonToTypescript, jsonToYaml, minifyJson, yamlToJson } from "../lib/formatter";
import type { FormatLanguage, IndentSize, JsonStats } from "../lib/types";

const SAMPLES = {
  json: JSON.stringify(
    {
      appName: "IT Tool Hub",
      version: "2.5.0",
      features: ["api-docs", "kanban", "dev-studio", "db-studio"],
      author: {
        name: "Admin",
        email: "admin@it-tool-hub.vn",
        active: true,
      },
      stats: {
        stars: 1200,
        forks: 340,
      },
    },
    null,
    2
  ),
  yaml: `appName: IT Tool Hub
version: 2.5.0
features:
  - api-docs
  - kanban
  - dev-studio
author:
  name: Admin
  email: admin@it-tool-hub.vn
  active: true`,
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<project>
  <name>IT Tool Hub</name>
  <version>2.5.0</version>
  <modules>
    <module id="1">dev-studio</module>
    <module id="2">db-studio</module>
  </modules>
</project>`,
  sql: `select u.id, u.name, u.email, count(o.id) as total_orders, sum(o.total_price) as revenue from users u left join orders o on u.id = o.user_id where u.status = 'active' and o.created_at >= '2026-01-01' group by u.id, u.name, u.email having count(o.id) > 5 order by revenue desc limit 20 offset 0;`,
};

export function FormatterStudio() {
  const [lang, setLang] = useState<FormatLanguage>("json");
  const [targetType, setTargetType] = useState<"format" | "minify" | "yaml" | "typescript" | "go">("format");
  const [indent, setIndent] = useState<IndentSize>("2");
  const [sortKeys, setSortKeys] = useState(false);
  const [input, setInput] = useState(SAMPLES.json);
  const [copied, setCopied] = useState(false);
  const rawId = useId();

  // Process output
  type FormatResult = { output: string; stats?: JsonStats; error?: string };
  const result: FormatResult = useMemo(() => {
    if (!input.trim()) return { output: "", stats: undefined, error: undefined };

    if (lang === "json") {
      if (targetType === "minify") return minifyJson(input);
      if (targetType === "yaml") return jsonToYaml(input, indent);
      if (targetType === "typescript") return jsonToTypescript(input, "ApiResponse");
      if (targetType === "go") return jsonToGo(input, "ApiResponse");
      return formatJson(input, indent, sortKeys);
    }

    if (lang === "yaml") {
      if (targetType === "format") return { output: yamlToJson(input, indent).output ? jsonToYaml(yamlToJson(input, indent).output, indent).output : input };
      return yamlToJson(input, indent);
    }

    if (lang === "xml") {
      return formatXml(input, indent);
    }

    if (lang === "sql") {
      return { output: formatSql(input, true) };
    }

    return { output: input };
  }, [input, lang, targetType, indent, sortKeys]);

  const copyOutput = async () => {
    if (!result.output) return;
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadOutput = () => {
    if (!result.output) return;
    const ext = lang === "json" ? (targetType === "typescript" ? "ts" : targetType === "go" ? "go" : targetType === "yaml" ? "yaml" : "json") : lang;
    const blob = new Blob([result.output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `formatted-code.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadSample = (selectedLang: FormatLanguage) => {
    setLang(selectedLang);
    setInput(SAMPLES[selectedLang]);
  };

  return (
    <DevStudioPage
      title="Format & Chuyển đổi dữ liệu"
      description="Làm đẹp, nén, kiểm tra cú pháp và chuyển đổi qua lại giữa JSON, YAML, XML, SQL, TypeScript và Go Struct."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Input Panel */}
        <div className="flex flex-col rounded-xl border bg-card p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex items-center gap-2">
              <label htmlFor={`${rawId}-lang`} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ngôn ngữ:</label>
              <Select
                id={`${rawId}-lang`}
                value={lang}
                onChange={(e) => {
                  const val = e.target.value as FormatLanguage;
                  setLang(val);
                  setTargetType("format");
                }}
                className="h-8 py-0 text-xs font-medium"
              >
                <option value="json">JSON</option>
                <option value="yaml">YAML</option>
                <option value="xml">XML / HTML</option>
                <option value="sql">SQL</option>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => loadSample(lang)}>
                <Sparkles className="size-3.5" /> Mẫu
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setInput("")}>
                <Trash2 className="size-3.5" /> Xoá
              </Button>
            </div>
          </div>

          <div className="flex-1 min-h-[360px] flex flex-col">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Dán mã ${lang.toUpperCase()} vào đây...`}
              className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[340px]"
              spellCheck={false}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
            <span>{input.length.toLocaleString()} ký tự · {input.split("\n").length} dòng</span>
          </div>
        </div>

        {/* Output Panel */}
        <div className="flex flex-col rounded-xl border bg-card p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex flex-wrap items-center gap-2">
              {lang === "json" && (
                <>
                  <Select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as typeof targetType)}
                    className="h-8 py-0 text-xs font-medium"
                  >
                    <option value="format">Làm đẹp (Beautify)</option>
                    <option value="minify">Nén gọn (Minify)</option>
                    <option value="yaml">Chuyển sang YAML</option>
                    <option value="typescript">Xuất TypeScript</option>
                    <option value="go">Xuất Go Struct</option>
                  </Select>

                  {targetType === "format" && (
                    <>
                      <Select
                        value={indent}
                        onChange={(e) => setIndent(e.target.value as IndentSize)}
                        className="h-8 py-0 text-xs"
                      >
                        <option value="2">2 spaces</option>
                        <option value="4">4 spaces</option>
                        <option value="tab">Tab</option>
                      </Select>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={sortKeys}
                          onChange={(e) => setSortKeys(e.target.checked)}
                          className="size-3.5 rounded accent-indigo-600"
                        />
                        Sắp xếp key
                      </label>
                    </>
                  )}
                </>
              )}

              {lang === "yaml" && (
                <Select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as typeof targetType)}
                  className="h-8 py-0 text-xs font-medium"
                >
                  <option value="format">Làm đẹp YAML</option>
                  <option value="json">Chuyển sang JSON</option>
                </Select>
              )}

              {lang === "xml" && (
                <Badge tone="blue">XML Formatted</Badge>
              )}

              {lang === "sql" && (
                <Badge tone="purple">SQL Keyword Uppercase</Badge>
              )}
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

          <div className="flex-1 min-h-[360px] flex flex-col">
            {result.error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-destructive text-xs font-mono leading-relaxed space-y-1">
                <p className="font-semibold text-sm">Phát hiện lỗi cú pháp:</p>
                <p>{result.error}</p>
              </div>
            ) : (
              <Textarea
                readOnly
                value={result.output}
                placeholder="Kết quả sau khi format sẽ hiển thị ở đây..."
                className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[340px] bg-muted/20"
                spellCheck={false}
              />
            )}
          </div>

          {result.stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t text-xs">
              <div className="rounded bg-muted/50 p-1.5 text-center">
                <span className="text-muted-foreground">Kích thước: </span>
                <span className="font-semibold">{(result.stats.bytes / 1024).toFixed(2)} KB</span>
              </div>
              <div className="rounded bg-muted/50 p-1.5 text-center">
                <span className="text-muted-foreground">Độ sâu: </span>
                <span className="font-semibold">{result.stats.depth} cấp</span>
              </div>
              <div className="rounded bg-muted/50 p-1.5 text-center">
                <span className="text-muted-foreground">Số keys: </span>
                <span className="font-semibold">{result.stats.keyCount}</span>
              </div>
              <div className="rounded bg-muted/50 p-1.5 text-center">
                <span className="text-muted-foreground">Objects / Arrays: </span>
                <span className="font-semibold">{result.stats.objectCount} / {result.stats.arrayCount}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </DevStudioPage>
  );
}
