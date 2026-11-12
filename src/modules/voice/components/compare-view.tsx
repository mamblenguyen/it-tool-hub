"use client";

import { useDeferredValue, useMemo } from "react";
import { Label, Textarea } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { compareTranscript } from "../compare";

/** Đối chiếu kết quả nhận dạng với văn bản gốc: % chính xác + tô màu từng chỗ sai. */
export function CompareView({ reference, onReference, transcript }: { reference: string; onReference: (v: string) => void; transcript: string }) {
  const ref = useDeferredValue(reference);
  const hyp = useDeferredValue(transcript);
  const result = useMemo(() => (ref.trim() && hyp.trim() ? compareTranscript(ref, hyp) : null), [ref, hyp]);
  const pct = result ? Math.round(result.accuracy * 1000) / 10 : 0;
  const tone = pct >= 95 ? "text-emerald-600 dark:text-emerald-400" : pct >= 85 ? "text-amber-600 dark:text-amber-400" : "text-destructive";
  const count = (op: string) => result?.ops.filter((o) => o.op === op).length ?? 0;

  return (
    <section className="rounded-xl border p-4">
      <Label htmlFor="stt-reference">Văn bản gốc</Label>
      <Textarea
        id="stt-reference"
        rows={4}
        value={reference}
        onChange={(e) => onReference(e.target.value)}
        placeholder="Dán văn bản đúng vào đây để biết nhận dạng chính xác bao nhiêu phần trăm và sai ở đâu."
        className="leading-6"
      />

      {result && (
        <>
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className={cn("text-3xl font-bold tabular-nums", tone)}>{pct}%</p>
              <p className="text-xs text-muted-foreground">từ đúng ({Math.max(0, result.refWords - result.errors)}/{result.refWords})</p>
            </div>
            <dl className="flex gap-4 text-xs">
              <div><dt className="text-muted-foreground">Sai từ</dt><dd className="font-semibold">{count("sub")}</dd></div>
              <div><dt className="text-muted-foreground">Thiếu</dt><dd className="font-semibold">{count("del")}</dd></div>
              <div><dt className="text-muted-foreground">Thừa</dt><dd className="font-semibold">{count("ins")}</dd></div>
            </dl>
            <p className="ml-auto max-w-xs text-xs text-muted-foreground">Không tính hoa/thường và dấu câu. Sai dấu thanh vẫn tính là sai.</p>
          </div>

          <p className="mt-3 rounded-lg bg-muted/40 p-3 text-sm leading-8">
            {result.ops.map((o, i) => {
              if (o.op === "same") return <span key={i}>{o.hyp} </span>;
              if (o.op === "sub")
                return (
                  <span key={i} title={`Đúng: “${o.ref}” — nhận dạng ra: “${o.hyp}”`} className="mr-1 inline-flex items-baseline gap-1 rounded bg-amber-500/15 px-1">
                    <span className="text-muted-foreground line-through">{o.hyp}</span>
                    <span className="font-medium text-amber-800 dark:text-amber-200">{o.ref}</span>
                  </span>
                );
              if (o.op === "del")
                return <span key={i} title="Bị thiếu trong kết quả" className="mr-1 rounded bg-destructive/10 px-1 font-medium text-destructive">+{o.ref}</span>;
              return <span key={i} title="Thừa trong kết quả" className="mr-1 rounded bg-muted px-1 text-muted-foreground line-through">{o.hyp}</span>;
            })}
          </p>
          <p className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span><span className="rounded bg-amber-500/15 px-1"><s>nhận ra</s> đúng</span> sai từ</span>
            <span><span className="rounded bg-destructive/10 px-1 text-destructive">+từ</span> bị thiếu</span>
            <span><span className="rounded bg-muted px-1"><s>từ</s></span> thừa</span>
          </p>
        </>
      )}
    </section>
  );
}
