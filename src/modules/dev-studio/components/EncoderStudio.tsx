"use client";

import { useId, useMemo, useState } from "react";
import { ArrowLeftRight, Check, Copy, FileText, KeyRound, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DevStudioPage } from "./DevStudioPage";
import { base64Decode, base64Encode, buildQueryString, htmlDecode, htmlEncode, parseQueryParams, toCamelCase, toConstantCase, toKebabCase, toPascalCase, toSentenceCase, toSnakeCase, toTitleCase, urlDecode, urlEncode, type QueryParamItem } from "../lib/encoder";

type SubMode = "base64" | "url" | "html" | "case";

export function EncoderStudio() {
  const [mode, setMode] = useState<SubMode>("base64");
  const [input, setInput] = useState("Xin chào! IT Tool Hub - Dev Studio 2026.");
  const [isDecode, setIsDecode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [params, setParams] = useState<QueryParamItem[]>([
    { key: "page", value: "1" },
    { key: "limit", value: "20" },
    { key: "keyword", value: "công cụ dev" },
  ]);
  const rawId = useId();

  // Compute output
  const output = useMemo(() => {
    if (!input) return "";
    try {
      if (mode === "base64") {
        return isDecode ? base64Decode(input) : base64Encode(input);
      }
      if (mode === "url") {
        return isDecode ? urlDecode(input) : urlEncode(input);
      }
      if (mode === "html") {
        return isDecode ? htmlDecode(input) : htmlEncode(input);
      }
      return "";
    } catch (e) {
      return `Lỗi: ${e instanceof Error ? e.message : "Chuyển đổi thất bại"}`;
    }
  }, [input, mode, isDecode]);

  const copyText = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setInput(result);
      setIsDecode(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <DevStudioPage
      title="Mã hoá Base64, URL &amp; Chuyển đổi ký tự"
      description="Chuyển đổi hai chiều Base64 (hỗ trợ Unicode tiếng Việt đầy đủ), URL encode/decode, mã hoá thực thể HTML và đổi kiểu chữ hoa/thường."
    >
      <div className="space-y-6">
        {/* Navigation Mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={mode === "base64" ? "default" : "outline"}
              onClick={() => setMode("base64")}
            >
              Base64
            </Button>
            <Button
              size="sm"
              variant={mode === "url" ? "default" : "outline"}
              onClick={() => setMode("url")}
            >
              URL Encode &amp; Query Params
            </Button>
            <Button
              size="sm"
              variant={mode === "html" ? "default" : "outline"}
              onClick={() => setMode("html")}
            >
              HTML Entities
            </Button>
            <Button
              size="sm"
              variant={mode === "case" ? "default" : "outline"}
              onClick={() => setMode("case")}
            >
              Text Case (camel, snake, kebab)
            </Button>
          </div>

          {mode !== "case" && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs font-semibold"
                onClick={() => setIsDecode(!isDecode)}
              >
                <ArrowLeftRight className="size-3.5" />
                {isDecode ? "Chế độ: Giải mã (DECODE)" : "Chế độ: Mã hoá (ENCODE)"}
              </Button>
            </div>
          )}
        </div>

        {/* Regular Converter (Base64, URL, HTML) */}
        {mode !== "case" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-sm font-semibold">
                  Đầu vào ({isDecode ? "Encoded" : "Plaintext"})
                </span>
                {mode === "base64" && !isDecode && (
                  <label className="cursor-pointer inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline">
                    <Upload className="size-3" /> Tải file lên để lấy Base64
                    <input type="file" className="hidden" onChange={handleFileUpload} />
                  </label>
                )}
              </div>
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập nội dung cần xử lý..."
                className="flex-1 font-mono text-xs leading-relaxed min-h-[220px]"
                spellCheck={false}
              />
              <div className="text-xs text-muted-foreground flex justify-between">
                <span>{input.length} ký tự</span>
                <button
                  type="button"
                  className="hover:underline"
                  onClick={() => setInput("")}
                >
                  Xoá trắng
                </button>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-sm font-semibold">
                  Kết quả ({isDecode ? "Decoded" : "Encoded"})
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => copyText(output)}
                  disabled={!output}
                >
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  {copied ? "Đã chép" : "Sao chép"}
                </Button>
              </div>
              <Textarea
                readOnly
                value={output}
                placeholder="Kết quả hiển thị tại đây..."
                className="flex-1 font-mono text-xs leading-relaxed min-h-[220px] bg-muted/20"
                spellCheck={false}
              />
              <div className="text-xs text-muted-foreground flex justify-between">
                <span>{output.length} ký tự</span>
                {mode === "base64" && (
                  <span>
                    Chênh lệch: {output.length ? `${Math.round((output.length / (input.length || 1)) * 100)}%` : "0%"}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* URL Query Params Builder Table (When in URL mode) */}
        {mode === "url" && (
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold">Bảng trực quan Query Parameters</span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setParams([...params, { key: "", value: "" }])}
              >
                + Thêm tham số
              </Button>
            </div>

            <div className="space-y-2">
              {params.map((p, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    placeholder="Key (vd: search)"
                    value={p.key}
                    onChange={(e) => {
                      const next = [...params];
                      next[idx].key = e.target.value;
                      setParams(next);
                      setInput(buildQueryString(next));
                    }}
                    className="font-mono text-xs"
                  />
                  <span className="text-muted-foreground">=</span>
                  <Input
                    placeholder="Value (vd: nextjs)"
                    value={p.value}
                    onChange={(e) => {
                      const next = [...params];
                      next[idx].value = e.target.value;
                      setParams(next);
                      setInput(buildQueryString(next));
                    }}
                    className="font-mono text-xs"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const next = params.filter((_, i) => i !== idx);
                      setParams(next);
                      setInput(buildQueryString(next));
                    }}
                    className="text-muted-foreground hover:text-destructive h-8 px-2"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t text-xs font-mono text-muted-foreground break-all">
              <b>Query string sinh ra: </b>?{buildQueryString(params)}
            </div>
          </div>
        )}

        {/* Case Converter Section */}
        {mode === "case" && (
          <div className="space-y-4">
            <div className="rounded-xl border bg-card p-4 shadow-xs space-y-2">
              <label className="text-sm font-semibold">Nhập đoạn văn bản cần đổi kiểu chữ:</label>
              <Input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập chuỗi văn bản bất kỳ..."
                className="font-mono text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { name: "camelCase", val: toCamelCase(input) },
                { name: "PascalCase", val: toPascalCase(input) },
                { name: "snake_case", val: toSnakeCase(input) },
                { name: "kebab-case", val: toKebabCase(input) },
                { name: "CONSTANT_CASE", val: toConstantCase(input) },
                { name: "Title Case", val: toTitleCase(input) },
                { name: "Sentence case", val: toSentenceCase(input) },
              ].map((c) => (
                <div key={c.name} className="rounded-lg border bg-card p-3 shadow-xs space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold">{c.name}</span>
                    <button
                      type="button"
                      className="hover:text-foreground inline-flex items-center gap-1"
                      onClick={() => copyText(c.val)}
                    >
                      <Copy className="size-3" /> Chép
                    </button>
                  </div>
                  <div className="font-mono text-xs bg-muted/30 p-2 rounded break-all font-medium text-foreground select-all">
                    {c.val || "(trống)"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DevStudioPage>
  );
}
