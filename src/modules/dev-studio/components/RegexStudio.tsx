"use client";

import { useId, useMemo, useState } from "react";
import { AlertCircle, Check, Copy, HelpCircle, Play, Regex, Replace, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DevStudioPage } from "./DevStudioPage";
import { REGEX_PRESETS, replaceRegex, testRegex, type RegexPreset } from "../lib/regex";

const FLAGS = [
  { flag: "g", label: "g (Global)", desc: "Tìm tất cả các kết quả thay vì dừng ở kết quả đầu" },
  { flag: "i", label: "i (Case-insensitive)", desc: "Không phân biệt hoa / thường" },
  { flag: "m", label: "m (Multiline)", desc: "^ và $ khớp ở đầu / cuối mỗi dòng" },
  { flag: "s", label: "s (DotAll)", desc: "Dấu chấm . khớp với cả ký tự xuống dòng" },
  { flag: "u", label: "u (Unicode)", desc: "Bật hỗ trợ Unicode đầy đủ" },
];

export function RegexStudio() {
  const [pattern, setPattern] = useState(REGEX_PRESETS[0].pattern);
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState(REGEX_PRESETS[0].sample);
  const [replaceStr, setReplaceStr] = useState("[MATCH]");
  const [showReplace, setShowReplace] = useState(false);
  const [copied, setCopied] = useState(false);
  const rawId = useId();

  const toggleFlag = (f: string) => {
    setFlags((prev) => (prev.includes(f) ? prev.replace(f, "") : prev + f));
  };

  const loadPreset = (preset: RegexPreset) => {
    setPattern(preset.pattern);
    setFlags(preset.flags);
    setText(preset.sample);
  };

  const testResult = useMemo(() => {
    return testRegex(pattern, flags, text);
  }, [pattern, flags, text]);

  const replaceResult = useMemo(() => {
    if (!showReplace) return null;
    return replaceRegex(pattern, flags, text, replaceStr);
  }, [pattern, flags, text, replaceStr, showReplace]);

  return (
    <DevStudioPage
      title="Regex Tester & Analyzer"
      description="Kiểm tra, phân tích các nhóm trích xuất (capture groups) và thay thế chuỗi bằng biểu thức chính quy (Regular Expressions) theo thời gian thực."
    >
      <div className="space-y-6">
        {/* Preset Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-indigo-600 dark:text-indigo-400" />
            <label htmlFor={`${rawId}-preset`} className="text-xs font-semibold text-muted-foreground">Mẫu Regex phổ biến:</label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REGEX_PRESETS.map((p) => (
              <Button
                key={p.name}
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => loadPreset(p)}
              >
                {p.name}
              </Button>
            ))}
          </div>
        </div>

        {/* Pattern & Flags */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Biểu thức Regex &amp; Cờ (Pattern &amp; Flags):
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg text-muted-foreground font-semibold">/</span>
            <div className="flex-1 min-w-[240px]">
              <Input
                type="text"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="Nhập regex pattern..."
                className="font-mono text-sm h-10 font-medium"
              />
            </div>
            <span className="font-mono text-lg text-muted-foreground font-semibold">/</span>
            <Input
              type="text"
              value={flags}
              onChange={(e) => setFlags(e.target.value)}
              placeholder="flags"
              className="font-mono text-xs h-10 w-20 text-center uppercase"
            />
          </div>

          {/* Flags Toggles */}
          <div className="flex flex-wrap gap-3 pt-1 border-t text-xs">
            {FLAGS.map((f) => (
              <label
                key={f.flag}
                className="flex items-center gap-1.5 text-muted-foreground cursor-pointer select-none hover:text-foreground"
                title={f.desc}
              >
                <input
                  type="checkbox"
                  checked={flags.includes(f.flag)}
                  onChange={() => toggleFlag(f.flag)}
                  className="size-3.5 rounded accent-indigo-600"
                />
                <span className="font-mono font-semibold">{f.flag}</span>
                <span>({f.label.split(" ")[1]})</span>
              </label>
            ))}
          </div>

          {!testResult.isValid && (
            <div className="flex items-center gap-1.5 text-xs text-destructive font-medium pt-1">
              <AlertCircle className="size-4" /> {testResult.error}
            </div>
          )}
        </div>

        {/* Test String and Matches */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Test String Input */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold">Văn bản kiểm tra (Test String)</span>
              <span className="text-xs text-muted-foreground">{text.length} ký tự</span>
            </div>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Dán văn bản bạn muốn kiểm tra khớp vào đây..."
              className="flex-1 font-mono text-xs leading-relaxed resize-y min-h-[220px]"
              spellCheck={false}
            />

            {/* Toggle Replace */}
            <div className="pt-2 border-t flex items-center justify-between">
              <Button
                size="sm"
                variant={showReplace ? "default" : "outline"}
                className="h-7 text-xs"
                onClick={() => setShowReplace(!showReplace)}
              >
                <Replace className="size-3.5" /> {showReplace ? "Đóng tính năng thay thế" : "Thử nghiệm thay thế (Replace)"}
              </Button>
            </div>

            {showReplace && (
              <div className="space-y-2 pt-2 border-t">
                <label className="text-xs font-medium text-muted-foreground block">
                  Chuỗi thay thế (hỗ trợ $1, $2 cho groups):
                </label>
                <Input
                  type="text"
                  value={replaceStr}
                  onChange={(e) => setReplaceStr(e.target.value)}
                  placeholder="Vd: [$1] hoặc [THAY_THE]"
                  className="font-mono text-xs"
                />
                {replaceResult && (
                  <div className="mt-2">
                    <span className="text-xs font-semibold text-muted-foreground block mb-1">Kết quả sau khi thay thế:</span>
                    <pre className="font-mono text-xs bg-muted/40 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap max-h-36">
                      {replaceResult.output}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Matches Output List */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Kết quả khớp (Matches)</span>
                {testResult.isValid && (
                  <Badge tone={testResult.matchCount > 0 ? "green" : "muted"}>
                    {testResult.matchCount} kết quả ({testResult.executionTimeMs}ms)
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[380px] space-y-2 pr-1">
              {testResult.matches.length === 0 ? (
                <div className="grid h-48 place-items-center text-center text-xs text-muted-foreground">
                  <p>Không có kết quả nào khớp với biểu thức regex hiện tại.</p>
                </div>
              ) : (
                testResult.matches.map((m, idx) => (
                  <div key={idx} className="rounded-lg border bg-muted/30 p-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        Match #{idx + 1}
                      </span>
                      <span className="text-muted-foreground font-mono text-[11px]">
                        Vị trí {m.index} – {m.index + m.length} ({m.length} ký tự)
                      </span>
                    </div>

                    <div className="font-mono bg-card p-1.5 rounded border font-medium text-foreground break-all">
                      {m.value}
                    </div>

                    {m.groups.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <span className="text-[11px] font-semibold text-muted-foreground">Capture Groups:</span>
                        <div className="grid gap-1 pl-2 border-l-2 border-indigo-500/40">
                          {m.groups.map((g, gi) => (
                            <div key={gi} className="flex items-baseline gap-2 font-mono text-[11px]">
                              <span className="text-muted-foreground">{g.name ?? `Group ${gi + 1}`}:</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium break-all">{g.value || '""'}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </DevStudioPage>
  );
}
