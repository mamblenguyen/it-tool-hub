"use client";

import { useEffect, useState } from "react";
import { Label, Select } from "@/components/ui/form";
import { convertCurrency, currencyList, currencyName, formatMoney, POPULAR, type Rates } from "./fx";
import { card, Field, Line, Note, num } from "./ui";

type Data = { rates: Rates; updated: string | null; provider: string };

export function CurrencyConverter() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState("100");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("VND");

  useEffect(() => {
    let alive = true;
    fetch("/api/fx")
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok || !j?.rates) throw new Error(j?.error ?? "Không lấy được tỷ giá");
        if (alive) setData(j as Data);
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Không lấy được tỷ giá"));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">{error}. Bạn thử tải lại trang sau ít phút.</p>;
  if (!data) return <p role="status" className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Đang lấy tỷ giá mới nhất…</p>;

  const list = currencyList(data.rates);
  const v = num(amount);
  const result = Number.isFinite(v) ? convertCurrency(v, from, to, data.rates) : null;
  const one = convertCurrency(1, from, to, data.rates);
  const updated = data.updated ? new Date(data.updated).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : null;
  const quick = POPULAR.filter((p) => p.code !== from && p.code in data.rates).slice(0, 10);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <Field id="amt" label="Số tiền" value={amount} onChange={setAmount} />
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div>
            <Label htmlFor="from">Từ</Label>
            <Select id="from" value={from} onChange={(e) => setFrom(e.target.value)}>{list.map((c) => <option key={c.code} value={c.code}>{c.code}{c.name !== c.code ? ` · ${c.name}` : ""}</option>)}</Select>
          </div>
          <button type="button" aria-label="Đổi chỗ hai đồng tiền" onClick={() => { setFrom(to); setTo(from); }} className="mb-0.5 grid size-9 place-items-center rounded-md border hover:bg-muted">⇄</button>
          <div>
            <Label htmlFor="to">Sang</Label>
            <Select id="to" value={to} onChange={(e) => setTo(e.target.value)}>{list.map((c) => <option key={c.code} value={c.code}>{c.code}{c.name !== c.code ? ` · ${c.name}` : ""}</option>)}</Select>
          </div>
        </div>
        <Note>
          Tỷ giá tham khảo lấy từ <a className="underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">ExchangeRate-API</a>, cập nhật mỗi ngày{updated ? ` (lần gần nhất ${updated})` : ""}. Đây là tỷ giá thị trường chung, không phải tỷ giá mua bán của ngân hàng; hãy hỏi ngân hàng khi giao dịch thật.
        </Note>
      </section>

      <section className={card}>
        {result !== null ? (
          <>
            <p className="text-sm text-muted-foreground">{formatMoney(v, from)} {from} =</p>
            <p className="break-all text-3xl font-bold">{formatMoney(result, to)} <span className="text-lg font-medium text-muted-foreground">{to}</span></p>
            {one !== null && <p className="mt-1 text-sm text-muted-foreground">1 {from} = {formatMoney(one, to)} {to}</p>}
            <div className="mt-3 border-t pt-2">
              <p className="pb-1 text-xs font-medium text-muted-foreground">{formatMoney(v, from)} {from} đổi ra các đồng tiền khác</p>
              {quick.map((c) => {
                const x = convertCurrency(v, from, c.code, data.rates);
                return x === null ? null : <Line key={c.code} label={`${c.code} · ${currencyName(c.code)}`} value={formatMoney(x, c.code)} />;
              })}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nhập số tiền để đổi.</p>
        )}
      </section>
    </div>
  );
}
