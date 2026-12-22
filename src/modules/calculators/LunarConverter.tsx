"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { parseDate, todayVN, WEEKDAYS } from "./dates";
import { MAX_YEAR, MIN_YEAR, describeDay, lunarToSolar } from "./lunar-convert";
import { card, Field, Line, Note, num, Tabs } from "./ui";

const viDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

export function LunarConverter() {
  const [tab, setTab] = useState<"solar" | "lunar">("solar");
  const [solar, setSolar] = useState("");
  const today = todayVN();
  const nowLunar = describeDay(today).lunar;
  const [day, setDay] = useState(String(nowLunar.day));
  const [month, setMonth] = useState(String(nowLunar.month));
  const [year, setYear] = useState(String(nowLunar.year));
  const [leap, setLeap] = useState<"no" | "yes">("no");

  const picked = solar ? parseDate(solar) : today;
  const inRange = picked && picked.getUTCFullYear() >= MIN_YEAR && picked.getUTCFullYear() <= MAX_YEAR;
  const date = tab === "solar" ? (inRange ? picked : null) : lunarToSolar(num(day), num(month), num(year), leap === "yes");
  const info = date ? describeDay(date) : null;

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "solar", label: "Dương → âm" }, { id: "lunar", label: "Âm → dương" }]} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          {tab === "solar" ? (
            <div>
              <Label htmlFor="solar">Ngày dương lịch (để trống là hôm nay)</Label>
              <Input id="solar" type="date" value={solar} min={`${MIN_YEAR}-01-01`} max={`${MAX_YEAR}-12-31`} onChange={(e) => setSolar(e.target.value)} />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Field id="ld" label="Ngày" value={day} onChange={setDay} inputMode="numeric" />
                <Field id="lm" label="Tháng" value={month} onChange={setMonth} inputMode="numeric" />
                <Field id="ly" label="Năm" value={year} onChange={setYear} inputMode="numeric" />
              </div>
              <Tabs value={leap} onChange={setLeap} items={[{ id: "no", label: "Tháng thường" }, { id: "yes", label: "Tháng nhuận" }]} />
            </>
          )}
          <Note>Âm lịch Việt Nam (múi giờ UTC+7), dùng được cho các năm {MIN_YEAR}–{MAX_YEAR}.</Note>
        </section>
        <section className={card}>
          {date && info ? (
            <>
              <p className="text-sm text-muted-foreground">{tab === "solar" ? "Ngày âm lịch" : "Ngày dương lịch"}</p>
              <p className="text-3xl font-bold">
                {tab === "solar" ? `${info.lunar.day}/${info.lunar.month}${info.lunar.leap ? " nhuận" : ""}/${info.lunar.year}` : viDate(date)}
              </p>
              <p className="mb-3 text-sm text-muted-foreground">{WEEKDAYS[date.getUTCDay()]}, {viDate(date)}</p>
              <Line label="Ngày" value={info.day} />
              <Line label="Năm" value={info.year} />
              {info.marks.length > 0 && <Line label="Ngày lễ, kỷ niệm" value={info.marks.join(", ")} />}
              <Line label="So với hôm nay" value={date.getTime() === today.getTime() ? "Hôm nay" : `${date > today ? "Còn" : "Đã qua"} ${Math.abs(Math.round((date.getTime() - today.getTime()) / 86_400_000)).toLocaleString("vi-VN")} ngày`} />
            </>
          ) : (
            <p role="alert" className="text-sm text-destructive">Ngày này không tồn tại hoặc ngoài khoảng {MIN_YEAR}–{MAX_YEAR}.</p>
          )}
        </section>
      </div>
    </div>
  );
}
