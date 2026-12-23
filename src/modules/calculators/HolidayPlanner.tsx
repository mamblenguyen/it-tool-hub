"use client";

import { useState } from "react";
import { daysBetween, parseDate, todayVN, WEEKDAYS } from "./dates";
import { breaks, bridge } from "./holiday-plan";
import { card, Note, Tabs } from "./ui";

const day = (iso: string) => {
  const d = parseDate(iso)!;
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};

export function HolidayPlanner() {
  const today = todayVN();
  const thisYear = today.getUTCFullYear();
  const [year, setYear] = useState(String(today.getUTCMonth() === 11 ? thisYear + 1 : thisYear));
  const list = breaks(Number(year));

  return (
    <div className="space-y-4">
      <Tabs value={year} onChange={setYear} items={[thisYear, thisYear + 1, thisYear + 2].map((y) => ({ id: String(y), label: `Năm ${y}` }))} />
      <ul className="space-y-3">
        {list.map((b) => {
          const left = daysBetween(today, parseDate(b.from)!);
          const past = parseDate(b.to)! < today;
          const tip = past ? null : bridge(b);
          return (
            <li key={b.from} className={`${card} ${past ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{b.names.join(", ")}</h2>
                <span className="text-sm text-muted-foreground">{past ? "đã qua" : left > 0 ? `còn ${left} ngày` : "đang nghỉ"}</span>
              </div>
              <p className="mt-1">{b.days > 1 ? `${day(b.from)} → ${day(b.to)}` : day(b.from)} · <b>nghỉ {b.days} ngày</b></p>
              {tip && <p className="mt-2 text-sm text-primary">Xin phép {tip.leave.map(day).join(" và ")} → nghỉ liền {tip.days} ngày ({day(tip.from)} đến {day(tip.to)}).</p>}
            </li>
          );
        })}
      </ul>
      <Note>Tính cho người nghỉ Thứ bảy và Chủ nhật. Lịch Tết, Quốc khánh của năm chưa công bố là ước tính; doanh nghiệp có thể chọn ngày nghỉ khác.</Note>
    </div>
  );
}
