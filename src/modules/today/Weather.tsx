"use client";

import { useEffect, useState } from "react";
import { useLocalState } from "../local-state";

const CITIES = [
  ["Hà Nội", 21.03, 105.85], ["TP. Hồ Chí Minh", 10.78, 106.7], ["Đà Nẵng", 16.05, 108.21], ["Hải Phòng", 20.86, 106.68], ["Cần Thơ", 10.04, 105.79],
  ["Huế", 16.46, 107.59], ["Nha Trang", 12.24, 109.19], ["Đà Lạt", 11.94, 108.44], ["Vinh", 18.68, 105.68], ["Buôn Ma Thuột", 12.67, 108.04],
] as const;

const SKY: [string, string][] = [["thunder", "Có dông"], ["rain", "Có mưa"], ["fog", "Sương mù"], ["partlycloudy", "Mây rải rác"], ["cloudy", "Nhiều mây"], ["fair", "Ít mây"], ["clearsky", "Trời quang"]];

type Now = { temp: number; sky: string; rain: number };

/** Thời tiết của MET Norway, gọi thẳng từ trình duyệt (giấy phép cho dùng thương mại, bắt buộc ghi nguồn). */
export function Weather() {
  const [city, setCity] = useLocalState("today:city", "Hà Nội");
  const [data, setData] = useState<{ city: string; now: Now | null }>({ city: "", now: null });

  useEffect(() => {
    const found = CITIES.find((c) => c[0] === city) ?? CITIES[0];
    const abort = new AbortController();
    fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${found[1]}&lon=${found[2]}`, { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json) => {
        const first = json.properties.timeseries[0].data;
        const code: string = first.next_1_hours?.summary?.symbol_code ?? "";
        setData({
          city,
          now: {
            temp: Math.round(first.instant.details.air_temperature),
            sky: SKY.find(([k]) => code.includes(k))?.[1] ?? "",
            rain: first.next_1_hours?.details?.precipitation_amount ?? 0,
          },
        });
      })
      .catch(() => {
        if (!abort.signal.aborted) setData({ city, now: null });
      });
    return () => abort.abort();
  }, [city]);

  const loading = data.city !== city;
  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Thời tiết</h2>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="h-8 rounded-md border bg-card px-2 text-sm" aria-label="Thành phố">
          {CITIES.map(([name]) => <option key={name}>{name}</option>)}
        </select>
      </div>
      {loading ? (
        <p className="mt-3 text-sm text-muted-foreground">Đang tải...</p>
      ) : data.now ? (
        <p className="mt-3"><span className="text-4xl font-bold">{data.now.temp}°C</span> <span className="text-muted-foreground">{data.now.sky}{data.now.rain > 0 ? ` · mưa ${data.now.rain} mm/giờ, nhớ mang áo mưa` : ""}</span></p>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Chưa lấy được dữ liệu thời tiết.</p>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">Nguồn: <a href="https://api.met.no/" target="_blank" rel="noreferrer" className="underline">MET Norway</a></p>
    </section>
  );
}
