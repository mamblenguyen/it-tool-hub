"use client";

import { useEffect, useState } from "react";
import { Input, Label, Select } from "@/components/ui/form";
import { card, Note, Tabs, vnd } from "@/modules/calculators/ui";
import { checkTicket, PRIZE_NAMES, REGIONS, type Day, type Region } from "./lottery";

const viDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function LotteryTool() {
  const [region, setRegion] = useState<Region>("mn");
  const [data, setData] = useState<{ region: Region; days: Day[] } | null>(null);
  const [failed, setFailed] = useState<Region | null>(null);
  const [date, setDate] = useState("");
  const [province, setProvince] = useState("");
  const [ticket, setTicket] = useState("");

  useEffect(() => {
    let stale = false;
    fetch(`/api/lottery?region=${region}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((body: { days: Day[] }) => {
        if (stale) return;
        setFailed(null);
        setData({ region, days: body.days });
      })
      .catch(() => !stale && setFailed(region));
    return () => {
      stale = true;
    };
  }, [region]);

  const days = data?.region === region ? data.days : [];
  const day = days.find((d) => d.date === date) ?? days[0];
  const draw = day?.draws.find((d) => d.province === province) ?? day?.draws[0];
  const south = region !== "mb";
  const length = draw?.prizes[0][0].length ?? 6;
  const number = ticket.replace(/\D/g, "");
  const wins = draw && number.length === length ? checkTicket(number, draw, south) : null;
  const total = wins?.reduce((s, w) => s + (w.amount ?? 0), 0) ?? 0;

  return (
    <div className="space-y-4">
      <Tabs value={region} onChange={(v) => { setRegion(v); setDate(""); setProvince(""); }} items={REGIONS.map((r) => ({ id: r.id, label: r.label }))} />
      {failed === region && <p role="alert" className="text-sm text-destructive">Chưa lấy được kết quả. Thử lại sau ít phút.</p>}
      {!day || !draw ? (
        failed !== region && <p className="text-sm text-muted-foreground">Đang tải kết quả…</p>
      ) : (
        <>
          <section className={`${card} grid gap-3 sm:grid-cols-3`}>
            <div>
              <Label htmlFor="day">Ngày quay</Label>
              <Select id="day" value={day.date} onChange={(e) => { setDate(e.target.value); setProvince(""); }}>{days.map((d) => <option key={d.date} value={d.date}>{viDay(d.date)}</option>)}</Select>
            </div>
            <div>
              <Label htmlFor="province">Đài</Label>
              <Select id="province" value={draw.province} onChange={(e) => setProvince(e.target.value)}>{day.draws.map((d) => <option key={d.province}>{d.province}</option>)}</Select>
            </div>
            <div>
              <Label htmlFor="ticket">Số vé của bạn ({length} chữ số)</Label>
              <Input id="ticket" inputMode="numeric" maxLength={length} value={ticket} onChange={(e) => setTicket(e.target.value)} autoComplete="off" />
            </div>
          </section>

          {wins && (
            <section role="status" className={`${card} ${wins.length ? "border-emerald-500 ring-1 ring-emerald-500" : ""}`}>
              {wins.length === 0 ? (
                <p>Vé <strong>{number}</strong> không trúng đài {draw.province} ngày {viDay(day.date)}.</p>
              ) : (
                <>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">Trúng {wins.length} giải{total > 0 ? `: ${vnd(total)} (trước thuế)` : ""}</p>
                  <ul className="mt-1 text-sm">
                    {wins.map((w, i) => <li key={i}>{w.prize} (số {w.number}){w.amount ? `: ${vnd(w.amount)}` : ""}</li>)}
                  </ul>
                </>
              )}
            </section>
          )}

          <section className={card}>
            <h2 className="mb-2 font-semibold">{draw.province}, {viDay(day.date)}</h2>
            <table className="w-full text-sm">
              <tbody>
                {draw.prizes.map((numbers, i) => (
                  <tr key={i} className="border-t">
                    <th scope="row" className="w-24 py-2 text-left font-medium text-muted-foreground">{PRIZE_NAMES[i]}</th>
                    <td className={`py-2 font-mono ${i === 0 ? "text-2xl font-bold text-red-600 dark:text-red-400" : "text-base"}`}>
                      <span className="flex flex-wrap gap-x-4 gap-y-1">{numbers?.map((n, j) => <span key={j}>{n}</span>)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
      <Note>Nguồn: xskt.com.vn. {south ? "Tiền thưởng theo vé 10.000 đ; hãy kiểm tra cơ cấu in trên vé. " : "Vé miền Bắc còn xét ký hiệu vé, công cụ này chỉ dò số. "}Kết quả chỉ để tham khảo; đối chiếu với công ty xổ số trước khi lĩnh thưởng.</Note>
    </div>
  );
}
