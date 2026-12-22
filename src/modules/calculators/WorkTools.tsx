"use client";

import { useState } from "react";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { parseDate, todayVN, toIso, WEEKDAYS } from "./dates";
import { annualLeave, countWorkdays, type WeekOff } from "./workdays";
import { formatInZone, ZONES, zonedToUtc } from "./timezones";
import { card, Field, Line, Note, num, Tabs } from "./ui";

const viDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const n1 = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

export function WorkdayCalculator() {
  const [tab, setTab] = useState<"days" | "leave">("days");
  const today = toIso(todayVN());
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [off, setOff] = useState<WeekOff>("sat-sun");
  const [extra, setExtra] = useState("");
  const [base, setBase] = useState<12 | 14 | 16>(12);
  const [years, setYears] = useState("3");
  const [months, setMonths] = useState("0");

  const a = parseDate(from);
  const b = parseDate(to);
  // ngày nghỉ riêng gõ kiểu Việt Nam dd/mm/yyyy
  const own = [...extra.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map((m) => `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  const r = a && b ? countWorkdays(a, b, off, own) : null;
  const leave = annualLeave(base, num(years), num(months));

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "days", label: "Đếm ngày công" }, { id: "leave", label: "Ngày phép năm" }]} />
      {tab === "days" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="from">Từ ngày</Label><Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div><Label htmlFor="to">Đến hết ngày</Label><Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            </div>
            <div>
              <Label htmlFor="off">Ngày nghỉ hằng tuần</Label>
              <Select id="off" value={off} onChange={(e) => setOff(e.target.value as WeekOff)}>
                <option value="sat-sun">Thứ Bảy và Chủ nhật</option>
                <option value="sat-half">Chủ nhật và chiều thứ Bảy</option>
                <option value="sun">Chỉ Chủ nhật</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="extra">Ngày công ty cho nghỉ thêm (dd/mm/yyyy, cách nhau tùy ý)</Label>
              <Textarea id="extra" rows={2} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="15/02/2027, 16/02/2027" />
            </div>
            <Note>Đã trừ 13 ngày lễ, Tết và nghỉ bù (24/11 áp dụng từ 2026, 27/7 từ 2027). Lịch Tết và ngày liền kề 2/9 của doanh nghiệp có thể khác; hãy đối chiếu với thông báo của công ty.</Note>
            {!r && <p role="alert" className="text-sm text-destructive">Ngày kết thúc phải sau ngày bắt đầu và khoảng tối đa 3 năm.</p>}
          </section>
          <section className={card}>
            {r ? (
              <>
                <p className="text-sm text-muted-foreground">Số ngày công</p>
                <p className="mb-3 text-3xl font-bold">{n1(r.workdays)} ngày</p>
                <Line label="Tổng số ngày" value={r.total} />
                <Line label="Nghỉ hằng tuần" value={n1(r.weekend)} />
                <Line label="Nghỉ lễ rơi trong khoảng" value={r.holidays.length} />
                {r.holidays.length > 0 && (
                  <ul className="mt-2 max-h-64 overflow-y-auto border-t pt-2 text-sm">
                    {r.holidays.map((h) => (
                      <li key={h.date} className="flex justify-between gap-3 py-0.5">
                        <span>{h.name}</span>
                        <span className="shrink-0 text-muted-foreground">{WEEKDAYS[parseDate(h.date)!.getUTCDay()]}, {viDay(h.date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Chọn hai ngày để đếm.</p>
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <div>
              <Label htmlFor="base">Điều kiện làm việc</Label>
              <Select id="base" value={base} onChange={(e) => setBase(Number(e.target.value) as 12 | 14 | 16)}>
                <option value={12}>Bình thường (12 ngày)</option>
                <option value={14}>Nặng nhọc, độc hại; người chưa thành niên, người khuyết tật (14 ngày)</option>
                <option value={16}>Đặc biệt nặng nhọc, độc hại (16 ngày)</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field id="years" label="Đã làm ở công ty" value={years} onChange={setYears} suffix="năm" inputMode="numeric" />
              <Field id="months" label="Thêm" value={months} onChange={setMonths} suffix="tháng" inputMode="numeric" />
            </div>
            <Note>Theo Điều 113 và 114 Bộ luật Lao động 2019. Thỏa ước công ty có thể cho nhiều hơn.</Note>
          </section>
          <section className={card}>
            {leave ? (
              <>
                <p className="text-sm text-muted-foreground">Ngày phép được hưởng mỗi năm</p>
                <p className="mb-3 text-3xl font-bold">{n1(leave.days)} ngày</p>
                {leave.bonus > 0 && <Line label="Trong đó thêm do thâm niên" value={`${leave.bonus} ngày`} />}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nhập số năm (0–50) và số tháng (0–11).</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export function TimeZoneConverter() {
  const [zone, setZone] = useState<string>(ZONES[0].id);
  const [local, setLocal] = useState("");
  const now = () => {
    const n = formatInZone(new Date(), zone);
    setLocal(`${n.date}T${n.time}`);
  };
  const at = local ? zonedToUtc(local, zone) : null;
  const base = at ? formatInZone(at, ZONES[0].id) : null;

  return (
    <div className="space-y-4">
      <section className={`${card} grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end`}>
        <div>
          <Label htmlFor="zone">Giờ ở</Label>
          <Select id="zone" value={zone} onChange={(e) => setZone(e.target.value)}>{ZONES.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}</Select>
        </div>
        <div><Label htmlFor="at">Ngày và giờ</Label><Input id="at" type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} /></div>
        <Button type="button" variant="outline" onClick={now}>Bây giờ</Button>
      </section>
      {at && base ? (
        <section className={card}>
          {ZONES.map((z) => {
            const t = formatInZone(at, z.id);
            const hour = Number(t.time.slice(0, 2));
            const diff = (t.offset - base.offset) / 60;
            return (
              <Line
                key={z.id}
                label={`${z.label}${z.id === ZONES[0].id ? "" : ` (${diff >= 0 ? "+" : ""}${n1(diff)} giờ so với VN)`}`}
                value={<span className={hour >= 8 && hour < 18 ? "font-bold text-emerald-600 dark:text-emerald-400" : ""}>{t.time} {viDay(t.date)}</span>}
              />
            );
          })}
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">Chọn ngày giờ hoặc bấm “Bây giờ”.</p>
      )}
      <Note>Giờ tô xanh là trong giờ hành chính (8–18 giờ) ở nơi đó. Giờ mùa hè được tính tự động.</Note>
    </div>
  );
}
