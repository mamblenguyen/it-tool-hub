"use client";

import { useEffect, useState } from "react";
import { card, Note } from "@/modules/calculators/ui";
import type { parseFuel, parseGold } from "./market";

type Market = { gold: ReturnType<typeof parseGold>; fuel: ReturnType<typeof parseFuel> };
const num = (n: number) => n.toLocaleString("vi-VN");
const CURRENCIES = [["USD", "Đô la Mỹ"], ["EUR", "Euro"], ["JPY", "Yên Nhật (100)"], ["GBP", "Bảng Anh"], ["CNY", "Nhân dân tệ"], ["KRW", "Won Hàn (100)"], ["AUD", "Đô la Úc"], ["SGD", "Đô la Singapore"], ["THB", "Bạt Thái"]] as const;

const Change = ({ value }: { value: number }) =>
  value === 0 ? <span className="text-muted-foreground">–</span> : <span className={value > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{value > 0 ? "▲" : "▼"} {num(Math.abs(value))}</span>;

function Table({ title, head, rows, note }: { title: string; head: string[]; rows: React.ReactNode[][] | null; note: string }) {
  return (
    <section className={`${card} overflow-x-auto`}>
      <h2 className="mb-2 font-semibold">{title}</h2>
      {rows ? (
        <table className="w-full min-w-[320px] text-sm">
          <thead className="text-muted-foreground"><tr>{head.map((h, i) => <th key={h} className={`py-1 font-medium ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={`py-1.5 ${j ? "pl-3 text-right tabular-nums" : ""}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa lấy được dữ liệu từ nguồn.</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{note}</p>
    </section>
  );
}

export function MarketTool() {
  const [market, setMarket] = useState<Market | null>(null);
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const get = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([get("/api/market"), get("/api/fx")]).then(([m, fx]) => {
      setMarket(m);
      setRates(fx?.rates ?? null);
      setLoading(false);
    });
  }, []);

  if (loading) return <p className="text-sm text-muted-foreground">Đang tải giá hôm nay…</p>;
  const vnd = rates?.VND;

  return (
    <div className="space-y-4">
      <Table
        title="Giá vàng (₫/lượng)"
        head={["Loại", "Mua vào", "Bán ra", "Thay đổi bán"]}
        rows={market?.gold?.items.map((g) => [g.name, num(g.buy), num(g.sell), <Change key="c" value={g.change} />]) ?? null}
        note={`Nguồn: vang.today.${market?.gold?.world ? ` Vàng thế giới: ${num(market.gold.world)} USD/ounce.` : ""}`}
      />
      <Table
        title="Giá xăng dầu Petrolimex (₫/lít)"
        head={["Mặt hàng", "Vùng 1", "Vùng 2", "Kỳ điều chỉnh"]}
        rows={market?.fuel?.items.map((f) => [f.name, num(f.zone1), num(f.zone2), <Change key="c" value={f.change} />]) ?? null}
        note="Nguồn: giaxanghomnay.com (tổng hợp từ Petrolimex, không phải trang chính thức). Cột cuối là thay đổi giá vùng 1 ở kỳ điều hành gần nhất."
      />
      <Table
        title="Tỷ giá tham khảo (₫)"
        head={["Ngoại tệ", "Đổi ra VND"]}
        rows={vnd ? CURRENCIES.flatMap(([code, label]) => (rates![code] ? [[`${label} (${code})`, num(Math.round((vnd / rates![code]) * (label.includes("(100)") ? 100 : 1)))]] : [])) : null}
        note="Nguồn: ExchangeRate-API, tỷ giá thị trường quốc tế cập nhật mỗi ngày; ngân hàng mua bán có chênh lệch."
      />
      <Note>Giá chỉ để tham khảo, hãy xem giá niêm yết tại nơi giao dịch trước khi mua bán.</Note>
    </div>
  );
}
