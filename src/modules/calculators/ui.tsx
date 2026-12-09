"use client";
/** Thành phần dùng chung của các tiện ích tính toán công khai. */
import { Input, Label } from "@/components/ui/form";

export const card = "rounded-xl border bg-card p-5 shadow-xs";

export const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} ₫`;

/**
 * Đọc số người dùng gõ theo thói quen Việt Nam: "1,5" là 1,5; "1.234.567" và "5.000" là số có dấu chấm ngăn nghìn;
 * "1.234,5" là 1234,5. Rỗng hoặc sai thì NaN.
 */
export const num = (text: string) => {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return NaN;
  const dots = (t.match(/\./g) ?? []).length;
  const commas = (t.match(/,/g) ?? []).length;
  let clean: string;
  if (dots > 0 && commas > 0) {
    // dấu đứng sau cùng là dấu thập phân
    const decimal = t.lastIndexOf(",") > t.lastIndexOf(".") ? "," : ".";
    const thousands = decimal === "," ? /\./g : /,/g;
    clean = t.replace(thousands, "").replace(decimal, ".");
  } else if (commas > 1) clean = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : "x";
  else if (commas === 1) clean = t.replace(",", ".");
  else if (dots > 1) clean = /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : "x";
  else if (/^\d{1,3}\.\d{3}$/.test(t)) clean = t.replace(/\./g, "");
  else clean = t;
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(clean) ? Number(clean) : NaN;
};

export function Field({ id, label, value, onChange, suffix, hint, inputMode = "decimal" }: { id: string; label: string; value: string; onChange: (v: string) => void; suffix?: string; hint?: string; inputMode?: "decimal" | "numeric" | "text" }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input id={id} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
        {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export const Line = ({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) => (
  <div className={`flex justify-between gap-3 py-1 ${strong ? "border-t text-lg font-bold" : "text-sm"}`}>
    <span>{label}</span>
    <span className="text-right">{value}</span>
  </div>
);

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-md px-3 py-1.5 text-sm transition ${value === t.id ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const Note = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;
