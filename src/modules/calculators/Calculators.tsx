"use client";

import { useState } from "react";
import { Input, Label, Select } from "@/components/ui/form";
import { electricityBill, grossToNet, loan, RULES_UPDATED } from "./rules";

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} ₫`;
const digits = (v: string, max = 1e12) => Math.min(max, Number(v.replace(/\D/g, "")) || 0);
const card = "rounded-xl border bg-card p-5 shadow-xs";

function Money({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} inputMode="numeric" value={value ? value.toLocaleString("vi-VN") : ""} onChange={(e) => onChange(digits(e.target.value))} />
    </div>
  );
}

const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-3 py-1 ${strong ? "border-t text-lg font-bold" : "text-sm"}`}><span>{label}</span><span>{value}</span></div>
);

export function SalaryCalculator() {
  const [gross, setGross] = useState(30_000_000);
  const [dependents, setDependents] = useState(0);
  const [region, setRegion] = useState<1 | 2 | 3 | 4>(1);
  const r = grossToNet(gross, dependents, region);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <Money id="gross" label="Lương gộp (gross) mỗi tháng" value={gross} onChange={setGross} />
        <div><Label htmlFor="dep">Số người phụ thuộc</Label><Input id="dep" type="number" min={0} max={20} value={dependents} onChange={(e) => setDependents(digits(e.target.value, 20))} /></div>
        <div>
          <Label htmlFor="region">Vùng</Label>
          <Select id="region" value={region} onChange={(e) => setRegion(Number(e.target.value) as 1 | 2 | 3 | 4)}>
            {[1, 2, 3, 4].map((v) => <option key={v} value={v}>Vùng {v}</option>)}
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">Áp dụng cho cá nhân cư trú, đóng bảo hiểm trên toàn bộ lương gộp. Số liệu cập nhật {RULES_UPDATED}; chỉ để tham khảo.</p>
      </section>
      <section className={card}>
        <Line label="BHXH (8%)" value={vnd(r.social)} />
        <Line label="BHYT (1,5%)" value={vnd(r.health)} />
        <Line label="BHTN (1%)" value={vnd(r.unemployment)} />
        <Line label="Thu nhập tính thuế" value={vnd(r.taxable)} />
        <Line label="Thuế thu nhập cá nhân" value={vnd(r.tax)} />
        <Line label="Thực nhận" value={vnd(r.net)} strong />
      </section>
    </div>
  );
}

export function LoanCalculator() {
  const [principal, setPrincipal] = useState(500_000_000);
  const [rate, setRate] = useState("9");
  const [months, setMonths] = useState(120);
  const [method, setMethod] = useState<"annuity" | "declining">("declining");
  const yearly = Math.min(100, Math.max(0, Number(rate.replace(",", ".")) || 0));
  const r = principal && months ? loan(principal, yearly, months, method) : null;
  return (
    <div className="space-y-4">
      <section className={`${card} grid gap-3 sm:grid-cols-4`}>
        <Money id="principal" label="Số tiền vay" value={principal} onChange={setPrincipal} />
        <div><Label htmlFor="rate">Lãi suất (%/năm)</Label><Input id="rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
        <div><Label htmlFor="months">Số tháng</Label><Input id="months" type="number" min={1} max={480} value={months} onChange={(e) => setMonths(digits(e.target.value, 480))} /></div>
        <div>
          <Label htmlFor="method">Cách trả</Label>
          <Select id="method" value={method} onChange={(e) => setMethod(e.target.value as "annuity" | "declining")}>
            <option value="declining">Dư nợ giảm dần</option>
            <option value="annuity">Trả đều hằng tháng</option>
          </Select>
        </div>
      </section>
      {r && (
        <>
          <section className={card}>
            <Line label="Tháng đầu trả" value={vnd(r.rows[0].payment)} />
            <Line label="Tháng cuối trả" value={vnd(r.rows[r.rows.length - 1].payment)} />
            <Line label="Tổng tiền lãi" value={vnd(r.interest)} />
            <Line label="Tổng phải trả" value={vnd(r.total)} strong />
          </section>
          <details className={card}>
            <summary className="cursor-pointer font-medium">Lịch trả từng tháng</summary>
            <div className="mt-3 max-h-96 overflow-auto">
              <table className="w-full text-right text-sm">
                <thead className="text-muted-foreground"><tr><th className="text-left">Tháng</th><th>Gốc</th><th>Lãi</th><th>Phải trả</th><th>Còn nợ</th></tr></thead>
                <tbody>
                  {r.rows.map((x) => <tr key={x.month} className="border-t"><td className="text-left">{x.month}</td><td>{vnd(x.principal)}</td><td>{vnd(x.interest)}</td><td>{vnd(x.payment)}</td><td>{vnd(x.balance)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

export function PowerCalculator() {
  const [kwh, setKwh] = useState(250);
  const [vat, setVat] = useState(8);
  const r = electricityBill(kwh, vat / 100);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <div><Label htmlFor="kwh">Số điện dùng trong tháng (kWh)</Label><Input id="kwh" inputMode="numeric" value={kwh || ""} onChange={(e) => setKwh(digits(e.target.value, 100_000))} /></div>
        <div><Label htmlFor="vat">Thuế VAT (%)</Label><Input id="vat" type="number" min={0} max={20} value={vat} onChange={(e) => setVat(digits(e.target.value, 20))} /></div>
        <p className="text-xs text-muted-foreground">Điện sinh hoạt một hộ, trọn tháng, biểu 5 bậc cập nhật {RULES_UPDATED}. Kiểm tra thuế VAT trên hóa đơn vì có thể thay đổi theo thời kỳ.</p>
      </section>
      <section className={card}>
        {r.lines.map((l, i) => <Line key={l.from} label={`Bậc ${i + 1}: ${l.kwh} kWh × ${l.price.toLocaleString("vi-VN")}`} value={vnd(l.amount)} />)}
        <Line label="Trước thuế" value={vnd(r.before)} />
        <Line label="VAT" value={vnd(r.tax)} />
        <Line label="Tiền điện" value={vnd(r.total)} strong />
      </section>
    </div>
  );
}
