"use client";

import { useState } from "react";
import { Label, Select } from "@/components/ui/form";
import { compound, discounted, doublingYears, monthlyForGoal, percentChange, percentOf, vat, whatPercent, type CompoundInput } from "./finance";
import { card, Field, Line, Note, num, Tabs, vnd } from "./ui";

const fmt = (n: number | null, digits = 2) => (n === null || !Number.isFinite(n) ? "—" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits }));

export function CompoundCalculator() {
  const [tab, setTab] = useState<"grow" | "goal">("grow");
  const [principal, setPrincipal] = useState("100.000.000");
  const [monthly, setMonthly] = useState("5.000.000");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState("10");
  const [perYear, setPerYear] = useState<CompoundInput["perYear"]>(12);
  const [goal, setGoal] = useState("1.000.000.000");

  const p = num(principal) || 0;
  const m = num(monthly) || 0;
  const r = num(rate);
  const y = num(years);
  const valid = Number.isFinite(r) && r >= 0 && r <= 100 && Number.isFinite(y) && y > 0 && y <= 100 && p >= 0 && m >= 0;
  const res = valid ? compound({ principal: p, monthly: m, ratePct: r, years: y, perYear }) : null;
  const g = num(goal);
  const need = valid && Number.isFinite(g) && g > 0 ? monthlyForGoal(g, p, r, y, perYear) : null;
  const dbl = valid ? doublingYears(r, perYear) : null;

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "grow", label: "Tiền sẽ có bao nhiêu" }, { id: "goal", label: "Cần góp bao nhiêu mỗi tháng" }]} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          <Field id="principal" label="Số tiền gửi ban đầu" value={principal} onChange={setPrincipal} suffix="₫" inputMode="numeric" />
          {tab === "grow" ? (
            <Field id="monthly" label="Góp thêm mỗi tháng" value={monthly} onChange={setMonthly} suffix="₫" inputMode="numeric" />
          ) : (
            <Field id="goal" label="Số tiền muốn có" value={goal} onChange={setGoal} suffix="₫" inputMode="numeric" />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field id="rate" label="Lãi suất" value={rate} onChange={setRate} suffix="%/năm" />
            <Field id="years" label="Thời gian" value={years} onChange={setYears} suffix="năm" />
          </div>
          <div>
            <Label htmlFor="per">Nhập lãi vào gốc</Label>
            <Select id="per" value={perYear} onChange={(e) => setPerYear(Number(e.target.value) as CompoundInput["perYear"])}>
              <option value={1}>Mỗi năm</option>
              <option value={4}>Mỗi quý</option>
              <option value={12}>Mỗi tháng</option>
              <option value={365}>Mỗi ngày</option>
            </Select>
          </div>
          <Note>Tiền góp thêm được tính vào cuối mỗi tháng. Lãi suất giả định không đổi và chưa trừ thuế, phí hay lạm phát; chỉ để tham khảo, không phải cam kết của ngân hàng.</Note>
          {!valid && <p role="alert" className="text-sm text-destructive">Kiểm tra lại: lãi suất 0–100%, thời gian 1–100 năm, số tiền không âm.</p>}
        </section>

        <section className={card}>
          {tab === "grow" && res && (
            <>
              <Line label="Tổng tiền gốc đã bỏ vào" value={vnd(res.contributed)} />
              <Line label="Tiền lãi" value={vnd(res.interest)} />
              <Line label={`Tổng sau ${fmt(y, 1)} năm`} value={vnd(res.balance)} strong />
              {dbl && <Note>Với lãi suất này, tiền gửi nhân đôi sau khoảng {fmt(dbl.exact, 1)} năm (quy tắc 72 cho {fmt(dbl.rule72, 1)} năm).</Note>}
            </>
          )}
          {tab === "goal" && need !== null && (
            <>
              <Line label="Số tiền muốn có" value={vnd(g)} />
              <Line label="Đã có sẵn" value={vnd(p)} />
              <Line label="Cần góp mỗi tháng" value={need === 0 ? "Không cần, số tiền ban đầu đã đủ" : vnd(need)} strong />
              {need > 0 && <Note>Tổng tiền góp trong {fmt(y, 1)} năm: {vnd(need * Math.round(y * 12))}.</Note>}
            </>
          )}
          {!res && <p className="text-sm text-muted-foreground">Nhập đủ số liệu để xem kết quả.</p>}
        </section>
      </div>

      {tab === "grow" && res && res.rows.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer font-medium">Bảng tăng trưởng từng năm</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Năm</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Tiền đã góp</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Tiền lãi</th>
                  <th className="py-1.5 text-right font-medium">Tổng</th>
                </tr>
              </thead>
              <tbody>
                {res.rows.map((row) => (
                  <tr key={row.year} className="border-b last:border-0">
                    <td className="py-1.5 pr-3">{row.year}</td>
                    <td className="py-1.5 pr-3 text-right">{vnd(row.contributed)}</td>
                    <td className="py-1.5 pr-3 text-right">{vnd(row.interest)}</td>
                    <td className="py-1.5 text-right font-medium">{vnd(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

export function PercentCalculator() {
  const [a1, setA1] = useState("15");
  const [b1, setB1] = useState("2.000.000");
  const [a2, setA2] = useState("300.000");
  const [b2, setB2] = useState("1.200.000");
  const [a3, setA3] = useState("80");
  const [b3, setB3] = useState("100");
  const [price, setPrice] = useState("1.000.000");
  const [d1, setD1] = useState("30");
  const [d2, setD2] = useState("10");
  const [amount, setAmount] = useState("1.100.000");
  const [vatRate, setVatRate] = useState("10");
  const [vatMode, setVatMode] = useState<"add" | "remove">("remove");

  const n = (s: string) => num(s);
  const r1 = Number.isFinite(n(a1)) && Number.isFinite(n(b1)) ? percentOf(n(a1), n(b1)) : null;
  const r2 = Number.isFinite(n(a2)) && Number.isFinite(n(b2)) ? whatPercent(n(a2), n(b2)) : null;
  const r3 = Number.isFinite(n(a3)) && Number.isFinite(n(b3)) ? percentChange(n(a3), n(b3)) : null;
  const dis = Number.isFinite(n(price)) && Number.isFinite(n(d1)) ? discounted(n(price), n(d1), Number.isFinite(n(d2)) ? n(d2) : 0) : null;
  const v = Number.isFinite(n(amount)) && Number.isFinite(n(vatRate)) ? vat(n(amount), n(vatRate), vatMode) : null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Tính % của một số</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field id="p1a" label="Phần trăm" value={a1} onChange={setA1} suffix="%" />
          <Field id="p1b" label="của số" value={b1} onChange={setB1} />
        </div>
        <Line label="Kết quả" value={fmt(r1, 4)} strong />
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Một số là bao nhiêu % của số kia</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field id="p2a" label="Số" value={a2} onChange={setA2} />
          <Field id="p2b" label="so với số" value={b2} onChange={setB2} />
        </div>
        <Line label="Kết quả" value={r2 === null ? "—" : `${fmt(r2, 4)}%`} strong />
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Tăng hay giảm bao nhiêu %</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field id="p3a" label="Từ" value={a3} onChange={setA3} />
          <Field id="p3b" label="Đến" value={b3} onChange={setB3} />
        </div>
        <Line label={r3 !== null && r3 < 0 ? "Giảm" : "Tăng"} value={r3 === null ? "—" : `${fmt(Math.abs(r3), 4)}%`} strong />
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Giá sau khi giảm</h2>
        <Field id="pr" label="Giá gốc" value={price} onChange={setPrice} suffix="₫" inputMode="numeric" />
        <div className="grid grid-cols-2 gap-3">
          <Field id="d1" label="Giảm" value={d1} onChange={setD1} suffix="%" />
          <Field id="d2" label="Giảm thêm (nếu có)" value={d2} onChange={setD2} suffix="%" />
        </div>
        {dis && (
          <>
            <Line label="Tiết kiệm" value={vnd(dis.saved)} />
            <Line label="Giá phải trả" value={vnd(dis.final)} strong />
            <Note>Hai mức giảm nối tiếp nhau nên không cộng dồn: tổng giảm thực tế là {fmt(dis.effectivePct, 2)}%.</Note>
          </>
        )}
      </section>

      <section className={`${card} space-y-3 md:col-span-2`}>
        <h2 className="font-semibold">Thuế giá trị gia tăng (VAT)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="va" label="Số tiền" value={amount} onChange={setAmount} suffix="₫" inputMode="numeric" />
          <Field id="vr" label="Thuế suất" value={vatRate} onChange={setVatRate} suffix="%" hint="Kiểm tra thuế suất đang áp dụng cho mặt hàng của bạn." />
          <div>
            <Label htmlFor="vm">Cách tính</Label>
            <Select id="vm" value={vatMode} onChange={(e) => setVatMode(e.target.value as "add" | "remove")}>
              <option value="remove">Số tiền đã gồm VAT, tách VAT ra</option>
              <option value="add">Số tiền chưa gồm VAT, cộng VAT vào</option>
            </Select>
          </div>
        </div>
        {v && (
          <div className="rounded-lg border p-3">
            <Line label="Giá chưa VAT" value={vnd(v.net)} />
            <Line label="Tiền VAT" value={vnd(v.tax)} />
            <Line label="Giá đã gồm VAT" value={vnd(v.gross)} strong />
          </div>
        )}
      </section>
    </div>
  );
}
