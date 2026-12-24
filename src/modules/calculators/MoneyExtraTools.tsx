"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/form";
import { flatPayment, installment } from "./installment";
import { isCurrency, readNumber, MAX_DECIMALS, MAX_DIGITS, UNITS, type Unit } from "./words";
import { compareUnitPrices } from "./household";
import { card, Field, Line, Note, num, Tabs, vnd } from "./ui";

const pct = (n: number) => `${n.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`;

export function NumberToWords() {
  const [value, setValue] = useState("12.500.000");
  const [unit, setUnit] = useState<Unit>("vnd");
  const [even, setEven] = useState(false);
  const [copied, setCopied] = useState("");
  const vi = readNumber(value, { unit, even });
  const en = readNumber(value, { unit, even, lang: "en" });
  // có đơn vị thì là một câu trên chứng từ, thêm dấu chấm cuối
  const end = unit === "none" ? "" : ".";

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setCopied("");
    }
  };

  return (
    <section className={`${card} space-y-3`}>
      <Field id="words-n" label="Số cần đọc" value={value} onChange={setValue} inputMode="decimal" hint={`Dấu chấm ngăn nghìn, dấu phẩy cho phần lẻ (vd 1.250,5). Tối đa ${MAX_DIGITS} chữ số, ${MAX_DECIMALS} số lẻ.`} />
      <div>
        <Label htmlFor="words-unit">Đơn vị</Label>
        <Select id="words-unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
          {UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
        </Select>
      </div>
      {isCurrency(unit) && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={even} onChange={(e) => setEven(e.target.checked)} />
          Thêm “chẵn” (tiếng Anh: “only”) khi số tiền không lẻ
        </label>
      )}
      {vi && en ? (
        <>
          {[{ title: "Tiếng Việt", text: `${vi}${end}` }, { title: "Tiếng Anh", text: `${en}${end}` }].map((r) => (
            <div key={r.title} className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{r.title}</p>
              <p className="mb-2 text-lg font-semibold">{r.text}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => copy(r.text)}>{copied === r.text ? "Đã chép" : "Chép"}</Button>
            </div>
          ))}
        </>
      ) : (
        <p role="alert" className="text-sm text-destructive">Số chưa đúng. Ví dụ hợp lệ: 3,5 hoặc 12.500.000 (phần lẻ dùng dấu phẩy, không dùng dấu chấm).</p>
      )}
    </section>
  );
}

export function InstallmentCalculator() {
  const [tab, setTab] = useState<"monthly" | "flat">("monthly");
  const [price, setPrice] = useState("20.000.000");
  const [down, setDown] = useState("6.000.000");
  const [fee, setFee] = useState("0");
  const [monthly, setMonthly] = useState("1.400.000");
  const [flat, setFlat] = useState("1,5");
  const [months, setMonths] = useState("12");

  const p = num(price);
  const d = num(down) || 0;
  const f = num(fee) || 0;
  const n = num(months);
  const pay = tab === "monthly" ? num(monthly) : n > 0 && num(flat) >= 0 ? flatPayment(p - d, num(flat), n) : NaN;
  const r = installment(p, d, f, pay, n);

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "monthly", label: "Biết tiền trả mỗi tháng" }, { id: "flat", label: "Biết lãi suất được báo (%/tháng)" }]} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          <Field id="price" label="Giá mua trả thẳng" value={price} onChange={setPrice} suffix="₫" inputMode="numeric" />
          <Field id="down" label="Trả trước" value={down} onChange={setDown} suffix="₫" inputMode="numeric" />
          <Field id="fee" label="Phí thu ngay (hồ sơ, bảo hiểm khoản vay…)" value={fee} onChange={setFee} suffix="₫" inputMode="numeric" />
          <div className="grid grid-cols-2 gap-3">
            {tab === "monthly" ? (
              <Field id="monthly" label="Trả mỗi tháng" value={monthly} onChange={setMonthly} suffix="₫" inputMode="numeric" />
            ) : (
              <Field id="flat" label="Lãi được báo" value={flat} onChange={setFlat} suffix="%/tháng" />
            )}
            <Field id="months" label="Số tháng" value={months} onChange={setMonths} inputMode="numeric" />
          </div>
          <Note>&quot;Lãi phẳng&quot; tính trên toàn bộ số vay suốt kỳ hạn dù bạn đã trả dần, nên lãi thật cao gần gấp đôi con số được báo.</Note>
          {!r && <p role="alert" className="text-sm text-destructive">Kiểm tra lại: trả trước cộng phí phải nhỏ hơn giá hàng, số tháng từ 1 đến 600.</p>}
        </section>
        <section className={card}>
          {r ? (
            <>
              <p className="text-sm text-muted-foreground">Lãi suất thật</p>
              <p className="text-4xl font-bold">{pct(r.yearlyNominal)}<span className="text-lg font-medium text-muted-foreground">/năm</span></p>
              <p className="mb-3 text-sm text-muted-foreground">{pct(r.monthlyRate)}/tháng trên dư nợ giảm dần; tính lãi nhập gốc là {pct(r.yearlyEffective)}/năm.</p>
              <Line label="Trả mỗi tháng" value={vnd(pay)} />
              <Line label="Tổng tiền bỏ ra" value={vnd(r.totalPaid)} />
              <Line label="Đắt hơn mua thẳng" value={vnd(r.extra)} strong />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Nhập đủ số liệu để xem lãi thật.</p>
          )}
        </section>
      </div>
    </div>
  );
}

export function UnitPriceCompare() {
  const [items, setItems] = useState([
    { price: "32.000", quantity: "800" },
    { price: "55.000", quantity: "1500" },
  ]);
  const result = compareUnitPrices(items.map((i) => ({ price: num(i.price), quantity: num(i.quantity) })));
  const set = (i: number, key: "price" | "quantity", v: string) => setItems((list) => list.map((x, j) => (j === i ? { ...x, [key]: v } : x)));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item, i) => {
          const row = result.rows[i];
          return (
            <section key={i} className={`${card} space-y-3 ${row?.cheapest && result.count > 1 ? "border-emerald-500 ring-1 ring-emerald-500" : ""}`}>
              <p className="font-semibold">Món {i + 1}</p>
              <div className="grid grid-cols-2 gap-3">
                <Field id={`price-${i}`} label="Giá" value={item.price} onChange={(v) => set(i, "price", v)} suffix="₫" inputMode="numeric" />
                <Field id={`qty-${i}`} label="Khối lượng / số lượng" value={item.quantity} onChange={(v) => set(i, "quantity", v)} />
              </div>
              {row && (
                <p className="text-sm">
                  <span className="text-xl font-bold">{row.unit.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ₫</span> / đơn vị
                  {result.count > 1 && (
                    <span className={`block ${row.cheapest ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                      {row.cheapest ? "Rẻ nhất" : `Đắt hơn ${pct(row.morePct)}`}
                    </span>
                  )}
                </p>
              )}
            </section>
          );
        })}
      </div>
      <div className="flex gap-2">
        {items.length < 6 && <Button type="button" variant="outline" onClick={() => setItems((l) => [...l, { price: "", quantity: "" }])}>Thêm món</Button>}
        {items.length > 2 && <Button type="button" variant="ghost" onClick={() => setItems((l) => l.slice(0, -1))}>Bớt món cuối</Button>}
      </div>
      <Note>Các món phải ghi cùng một đơn vị (đều là gam, đều là ml, đều là cái).</Note>
    </div>
  );
}
