"use client";

import { useState } from "react";
import { Label, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { bmi, ftInToCm, lbToKg } from "./health";
import { addDays, ageInfo, difference, parseDate, todayVN, toIso, WEEKDAYS } from "./dates";
import { UNIT_GROUPS, convert, formatNumber } from "./units";
import { card, Field, Line, Note, num, Tabs } from "./ui";

const viDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

export function BmiCalculator() {
  const [system, setSystem] = useState<"metric" | "imperial">("metric");
  const [kg, setKg] = useState("65");
  const [cm, setCm] = useState("165");
  const [lb, setLb] = useState("143");
  const [ft, setFt] = useState("5");
  const [inch, setInch] = useState("5");

  const weight = system === "metric" ? num(kg) : lbToKg(num(lb));
  const height = system === "metric" ? num(cm) : ftInToCm(num(ft), num(inch) || 0);
  const r = Number.isFinite(weight) && Number.isFinite(height) ? bmi(weight, height) : null;
  const tone = r?.cls.tone === "green" ? "text-emerald-600 dark:text-emerald-400" : r?.cls.tone === "amber" ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400";
  // thanh đo từ BMI 15 đến 35
  const pos = r ? Math.max(0, Math.min(100, ((r.bmi - 15) / 20) * 100)) : 0;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <Tabs value={system} onChange={setSystem} items={[{ id: "metric", label: "kg, cm" }, { id: "imperial", label: "lb, ft/in" }]} />
        {system === "metric" ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id="kg" label="Cân nặng" value={kg} onChange={setKg} suffix="kg" />
            <Field id="cm" label="Chiều cao" value={cm} onChange={setCm} suffix="cm" />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <Field id="lb" label="Cân nặng" value={lb} onChange={setLb} suffix="lb" />
            <Field id="ft" label="Cao" value={ft} onChange={setFt} suffix="ft" />
            <Field id="in" label="Thêm" value={inch} onChange={setInch} suffix="in" />
          </div>
        )}
        <Note>Phân loại theo ngưỡng WHO khu vực châu Á - Thái Bình Dương: bình thường 18,5–22,9. BMI không phân biệt cơ bắp và mỡ, không dùng cho trẻ em, phụ nữ mang thai hay vận động viên; chỉ để tham khảo, không thay lời khuyên của bác sĩ.</Note>
        {!r && <p role="alert" className="text-sm text-destructive">Nhập cân nặng 10–400 kg và chiều cao 80–250 cm.</p>}
      </section>

      <section className={card}>
        {r ? (
          <>
            <p className="text-sm text-muted-foreground">Chỉ số BMI của bạn</p>
            <p className={`text-4xl font-bold ${tone}`}>{r.bmi.toLocaleString("vi-VN")}</p>
            <p className={`mb-3 text-lg font-semibold ${tone}`}>{r.cls.label}</p>
            <div className="relative mb-1 h-3 overflow-hidden rounded-full" style={{ background: "linear-gradient(90deg,#f59e0b 0%,#f59e0b 17.5%,#10b981 17.5%,#10b981 39.5%,#f59e0b 39.5%,#f59e0b 50%,#ef4444 50%,#ef4444 100%)" }}>
              <span className="absolute top-0 h-3 w-1 -translate-x-1/2 bg-foreground" style={{ left: `${pos}%` }} />
            </div>
            <div className="mb-3 flex justify-between text-[11px] text-muted-foreground"><span>15</span><span>18,5</span><span>23</span><span>25</span><span>35</span></div>
            <Line label="Cân nặng khỏe mạnh cho chiều cao này" value={`${r.healthyMin.toLocaleString("vi-VN")} – ${r.healthyMax.toLocaleString("vi-VN")} kg`} />
            {r.toLose > 0 && <Line label="Cần giảm để về mức bình thường" value={`${r.toLose.toLocaleString("vi-VN")} kg`} />}
            {r.toGain > 0 && <Line label="Cần tăng để về mức bình thường" value={`${r.toGain.toLocaleString("vi-VN")} kg`} />}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nhập cân nặng và chiều cao để xem chỉ số.</p>
        )}
      </section>
    </div>
  );
}

export function AgeCalculator() {
  const [tab, setTab] = useState<"age" | "diff" | "add">("age");
  const [birth, setBirth] = useState("");
  const [refDay, setRefDay] = useState("");
  const [d1, setD1] = useState("");
  const [d2, setD2] = useState("");
  const [base, setBase] = useState("");
  const [n, setN] = useState("30");
  const [sign, setSign] = useState<"+" | "-">("+");

  const today = todayVN();
  const ref = refDay ? parseDate(refDay) : today;
  const b = parseDate(birth);
  const info = b && ref ? ageInfo(b, ref) : null;
  const a = parseDate(d1);
  const c = parseDate(d2);
  const diff = a && c ? difference(a, c) : null;
  const baseDate = parseDate(base);
  const days = Math.trunc(num(n));
  const added = baseDate && Number.isFinite(days) && Math.abs(days) <= 365_000 ? addDays(baseDate, sign === "+" ? days : -days) : null;

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "age", label: "Tính tuổi" }, { id: "diff", label: "Hai ngày cách nhau" }, { id: "add", label: "Cộng / trừ ngày" }]} />

      {tab === "age" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <div>
              <Label htmlFor="birth">Ngày sinh (dương lịch)</Label>
              <Input id="birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} max={toIso(today)} />
            </div>
            <div>
              <Label htmlFor="ref">Tính đến ngày (để trống là hôm nay)</Label>
              <Input id="ref" type="date" value={refDay} onChange={(e) => setRefDay(e.target.value)} />
            </div>
            {birth && !b && <p role="alert" className="text-sm text-destructive">Ngày sinh không hợp lệ.</p>}
            {b && ref && b > ref && <p role="alert" className="text-sm text-destructive">Ngày sinh phải trước ngày tính tuổi.</p>}
            <Note>Âm lịch tính theo giờ Việt Nam (múi giờ UTC+7). Tuổi mụ (tuổi âm) tính là 1 tuổi khi sinh ra và tăng thêm 1 mỗi dịp Tết Nguyên đán.</Note>
          </section>

          <section className={card}>
            {info && ref ? (
              <>
                <p className="text-sm text-muted-foreground">Tuổi hiện tại</p>
                <p className="text-3xl font-bold">{info.age.years} tuổi</p>
                <p className="mb-3 text-sm text-muted-foreground">{info.age.months} tháng {info.age.days} ngày</p>
                <Line label="Sinh vào" value={WEEKDAYS[info.weekday]} />
                <Line label="Tổng số ngày đã sống" value={info.totalDays.toLocaleString("vi-VN")} />
                <Line label="Tổng số tuần" value={info.totalWeeks.toLocaleString("vi-VN")} />
                <Line label="Tổng số tháng" value={info.totalMonths.toLocaleString("vi-VN")} />
                <Line label={`Sinh nhật dương lịch (tròn ${info.next.turning})`} value={info.next.inDays === 0 ? "Hôm nay 🎂" : `${viDate(info.next.date)}, còn ${info.next.inDays} ngày`} />
                <div className="mt-3 border-t pt-3">
                  <Line label="Ngày sinh âm lịch" value={`${info.lunar.birth.day}/${info.lunar.birth.month}${info.lunar.birth.leap ? " (nhuận)" : ""}/${info.lunar.birth.year}`} />
                  <Line label="Năm sinh" value={info.lunar.birth.canChi} />
                  <Line label="Tuổi âm (tuổi mụ)" value={info.lunar.mu} />
                  {info.lunar.nextBirthday && <Line label="Sinh nhật âm lịch tới" value={info.lunar.nextBirthday.inDays === 0 ? "Hôm nay 🎂" : `${viDate(info.lunar.nextBirthday.date)}, còn ${info.lunar.nextBirthday.inDays} ngày`} />}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Chọn ngày sinh để xem tuổi và đếm ngược sinh nhật.</p>
            )}
          </section>
        </div>
      )}

      {tab === "diff" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <div><Label htmlFor="d1">Từ ngày</Label><Input id="d1" type="date" value={d1} onChange={(e) => setD1(e.target.value)} /></div>
            <div><Label htmlFor="d2">Đến ngày</Label><Input id="d2" type="date" value={d2} onChange={(e) => setD2(e.target.value)} /></div>
            <Note>Ngày làm việc tính từ thứ Hai đến thứ Sáu, chưa trừ ngày lễ.</Note>
          </section>
          <section className={card}>
            {diff ? (
              <>
                <p className="text-3xl font-bold">{diff.totalDays.toLocaleString("vi-VN")} ngày</p>
                <p className="mb-3 text-sm text-muted-foreground">{diff.reversed ? "(đã đổi chỗ hai ngày cho đúng thứ tự)" : ""}</p>
                <Line label="Tính theo lịch" value={`${diff.years} năm ${diff.months} tháng ${diff.days} ngày`} />
                <Line label="Số tuần" value={`${diff.weeks} tuần ${diff.weekRemainder} ngày`} />
                <Line label="Ngày làm việc (T2–T6)" value={diff.workingDays.toLocaleString("vi-VN")} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Chọn hai ngày để xem khoảng cách.</p>
            )}
          </section>
        </div>
      )}

      {tab === "add" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} space-y-3`}>
            <div><Label htmlFor="base">Ngày bắt đầu</Label><Input id="base" type="date" value={base} onChange={(e) => setBase(e.target.value)} /></div>
            <div className="grid grid-cols-[90px_1fr] gap-3">
              <div>
                <Label htmlFor="sign">Phép tính</Label>
                <Select id="sign" value={sign} onChange={(e) => setSign(e.target.value as "+" | "-")}><option value="+">Cộng</option><option value="-">Trừ</option></Select>
              </div>
              <Field id="n" label="Số ngày" value={n} onChange={setN} suffix="ngày" inputMode="numeric" />
            </div>
          </section>
          <section className={card}>
            {added ? (
              <>
                <p className="text-sm text-muted-foreground">Kết quả</p>
                <p className="text-3xl font-bold">{viDate(added)}</p>
                <p className="text-sm text-muted-foreground">{WEEKDAYS[added.getUTCDay()]}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Chọn ngày bắt đầu và nhập số ngày.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export function UnitConverter() {
  const [group, setGroup] = useState("length");
  const [from, setFrom] = useState("km");
  const [to, setTo] = useState("m");
  const [value, setValue] = useState("1");
  const g = UNIT_GROUPS.find((x) => x.id === group)!;

  const pickGroup = (id: string) => {
    const next = UNIT_GROUPS.find((x) => x.id === id)!;
    setGroup(id);
    setFrom(next.units[Math.min(2, next.units.length - 1)].id);
    setTo(next.units[0].id);
  };

  const v = num(value);
  const result = Number.isFinite(v) ? convert(group, from, to, v) : null;
  const toUnit = g.units.find((u) => u.id === to)!;
  const fromUnit = g.units.find((u) => u.id === from)!;

  return (
    <div className="space-y-4">
      <Tabs value={group} onChange={pickGroup} items={UNIT_GROUPS.map((x) => ({ id: x.id, label: x.label }))} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          <Field id="uv" label="Giá trị" value={value} onChange={setValue} />
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <Label htmlFor="uf">Từ</Label>
              <Select id="uf" value={from} onChange={(e) => setFrom(e.target.value)}>{g.units.map((u) => <option key={u.id} value={u.id}>{u.label} ({u.symbol})</option>)}</Select>
            </div>
            <button type="button" aria-label="Đổi chỗ hai đơn vị" onClick={() => { setFrom(to); setTo(from); }} className="mb-0.5 grid size-9 place-items-center rounded-md border hover:bg-muted">⇄</button>
            <div>
              <Label htmlFor="ut">Sang</Label>
              <Select id="ut" value={to} onChange={(e) => setTo(e.target.value)}>{g.units.map((u) => <option key={u.id} value={u.id}>{u.label} ({u.symbol})</option>)}</Select>
            </div>
          </div>
          {group === "area" && <Note>Sào Bắc Bộ = 360 m². Công đất Nam Bộ = 1.000 m² (có nơi dùng 1.296 m², tùy địa phương). Lượng vàng = 37,5 g.</Note>}
        </section>

        <section className={card}>
          {result !== null ? (
            <>
              <p className="text-sm text-muted-foreground">{formatNumber(v)} {fromUnit.symbol} =</p>
              <p className="break-all text-3xl font-bold">{formatNumber(result)} <span className="text-lg font-medium text-muted-foreground">{toUnit.symbol}</span></p>
              <div className="mt-3 border-t pt-2">
                {g.units.filter((u) => u.id !== from).map((u) => (
                  <Line key={u.id} label={u.label} value={`${formatNumber(convert(group, from, u.id, v) ?? NaN)} ${u.symbol}`} />
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Nhập một số để đổi.</p>
          )}
        </section>
      </div>
    </div>
  );
}
