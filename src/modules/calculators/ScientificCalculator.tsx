"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { evaluate, formatResult, toInput, type AngleMode } from "./scientific";
import { card, Note, Tabs } from "./ui";

const KEYS = [
  "sin(", "cos(", "tan(", "√(", "^",
  "ln(", "log(", "(", ")", "!",
  "7", "8", "9", "÷", "C",
  "4", "5", "6", "×", "⌫",
  "1", "2", "3", "−", "%",
  "0", ",", "π", "+", "=",
];
const NAMES: Record<string, string> = { C: "Xóa hết", "⌫": "Xóa một ký tự", "=": "Tính", "^": "Lũy thừa", "!": "Giai thừa", "√(": "Căn bậc hai" };

export function ScientificCalculator() {
  const [expr, setExpr] = useState("");
  const [angle, setAngle] = useState<AngleMode>("deg");
  const [history, setHistory] = useState<{ expr: string; result: number }[]>([]);
  const [error, setError] = useState(false);
  const preview = expr ? evaluate(expr, angle) : null;

  const edit = (next: string) => {
    setExpr(next);
    setError(false);
  };
  const commit = () => {
    if (!expr) return;
    if (preview === null) return setError(true);
    setHistory((h) => [{ expr, result: preview }, ...h].slice(0, 20));
    edit(toInput(preview));
  };
  const press = (k: string) => {
    if (k === "C") edit("");
    else if (k === "⌫") edit(expr.replace(/(sin\(|cos\(|tan\(|log\(|ln\(|√\(|.)$/, ""));
    else if (k === "=") commit();
    else edit(expr + k);
  };

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
      <section className={`${card} space-y-3`}>
        <Tabs value={angle} onChange={setAngle} items={[{ id: "deg", label: "Độ" }, { id: "rad", label: "Radian" }]} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commit();
          }}
        >
          <Label htmlFor="expr">Phép tính (gõ bàn phím hoặc bấm nút)</Label>
          <Input id="expr" value={expr} onChange={(e) => edit(e.target.value)} onKeyDown={(e) => e.key === "Escape" && edit("")} autoComplete="off" spellCheck={false} className="h-12 text-right font-mono text-xl" />
        </form>
        <p aria-live="polite" className={`min-h-9 break-all text-right text-3xl font-bold ${error ? "text-destructive" : ""}`}>
          {error ? "Phép tính chưa đúng" : preview === null ? "" : `= ${formatResult(preview)}`}
        </p>
        <div className="grid grid-cols-5 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={NAMES[k]}
              onClick={() => press(k)}
              className={`h-11 rounded-lg border text-base transition active:scale-95 ${k === "=" ? "bg-primary font-bold text-primary-foreground" : /^[0-9,]$/.test(k) ? "bg-background font-semibold hover:bg-muted" : "bg-muted/60 hover:bg-muted"}`}
            >
              {k === "(" ? k : k.replace("(", "")}
            </button>
          ))}
        </div>
        <Note>Dấu phẩy là dấu thập phân, không gõ dấu chấm ngăn nghìn. 200 + 10% = 220.</Note>
      </section>

      <section className={card}>
        <p className="mb-2 text-sm font-semibold">Lịch sử</p>
        {history.length === 0 && <p className="text-sm text-muted-foreground">Bấm = để lưu phép tính vào đây (mất khi tải lại trang).</p>}
        <ul className="space-y-1">
          {history.map((h, i) => (
            <li key={history.length - i}>
              <button type="button" onClick={() => edit(toInput(h.result))} title="Dùng lại kết quả" className="w-full rounded-md px-2 py-1 text-right hover:bg-muted">
                <span className="block break-all text-xs text-muted-foreground">{h.expr}</span>
                <span className="block break-all font-semibold">{formatResult(h.result)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
