"use client";

import { useState } from "react";
import { Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { parseDate, todayVN, toIso, WEEKDAYS } from "./dates";
import { ACTIVITY, FALL_ASLEEP, cycles, energy, formatClock, parseClock, pregnancy, sleepTimes } from "./wellness";
import { card, Field, Line, Note, num, Tabs } from "./ui";

const viDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const kcal = (n: number) => `${n.toLocaleString("vi-VN")} kcal`;

export function EnergyCalculator() {
  const [sex, setSex] = useState<"male" | "female">("female");
  const [age, setAge] = useState("30");
  const [kg, setKg] = useState("55");
  const [cm, setCm] = useState("160");
  const [factor, setFactor] = useState<number>(ACTIVITY[1].factor);
  const r = energy(sex, num(age), num(kg), num(cm), factor);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <Tabs value={sex} onChange={setSex} items={[{ id: "female", label: "Nữ" }, { id: "male", label: "Nam" }]} />
        <div className="grid grid-cols-3 gap-3">
          <Field id="age" label="Tuổi" value={age} onChange={setAge} inputMode="numeric" />
          <Field id="kg" label="Nặng" value={kg} onChange={setKg} suffix="kg" />
          <Field id="cm" label="Cao" value={cm} onChange={setCm} suffix="cm" />
        </div>
        <div>
          <Label htmlFor="activity">Mức vận động</Label>
          <Select id="activity" value={factor} onChange={(e) => setFactor(Number(e.target.value))}>
            {ACTIVITY.map((a) => <option key={a.factor} value={a.factor}>{a.label}</option>)}
          </Select>
        </div>
        <Note>Công thức Mifflin-St Jeor, chỉ là ước lượng cho người lớn khỏe mạnh. Không dùng khi mang thai, cho con bú hoặc đang điều trị bệnh; hãy hỏi bác sĩ.</Note>
        {!r && <p role="alert" className="text-sm text-destructive">Nhập tuổi 15–80, cân nặng 30–300 kg, chiều cao 120–230 cm.</p>}
      </section>
      <section className={card}>
        {r ? (
          <>
            <p className="text-sm text-muted-foreground">Năng lượng tiêu hao mỗi ngày (TDEE)</p>
            <p className="mb-3 text-3xl font-bold">{kcal(r.tdee)}</p>
            <Line label="Chuyển hóa cơ bản (BMR)" value={kcal(r.bmr)} />
            <Line label="Ăn để giữ cân" value={kcal(r.tdee)} />
            <Line label="Ăn để giảm cân từ từ" value={kcal(r.lose)} />
            <Line label="Ăn để tăng cân" value={kcal(r.gain)} />
            <Line label="Nước nên uống mỗi ngày" value={`${r.waterMin.toLocaleString("vi-VN")} – ${r.waterMax.toLocaleString("vi-VN")} lít`} strong />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nhập đủ số liệu để xem kết quả.</p>
        )}
      </section>
    </div>
  );
}

export function PregnancyCalculator() {
  const [lmp, setLmp] = useState("");
  const [cycle, setCycle] = useState("28");
  const today = todayVN();
  const date = parseDate(lmp);
  const r = date ? pregnancy(date, today, num(cycle)) : null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <div>
          <Label htmlFor="lmp">Ngày đầu của kỳ kinh cuối</Label>
          <Input id="lmp" type="date" value={lmp} max={toIso(today)} onChange={(e) => setLmp(e.target.value)} />
        </div>
        <Field id="cycle" label="Độ dài chu kỳ" value={cycle} onChange={setCycle} suffix="ngày" inputMode="numeric" />
        <Note>Chỉ là ước tính. Siêu âm ba tháng đầu và bác sĩ sản khoa cho ngày dự sinh chính xác hơn. Số liệu bạn nhập không được gửi đi đâu.</Note>
        {lmp && !r && <p role="alert" className="text-sm text-destructive">Kiểm tra lại: ngày không ở tương lai, không quá 44 tuần trước, chu kỳ 20–45 ngày.</p>}
      </section>
      <section className={card}>
        {r ? (
          <>
            <p className="text-sm text-muted-foreground">Ngày dự sinh</p>
            <p className="text-3xl font-bold">{viDate(r.due)}</p>
            <p className="mb-3 text-sm text-muted-foreground">{WEEKDAYS[r.due.getUTCDay()]}</p>
            <Line label="Tuổi thai hôm nay" value={`${r.weeks} tuần ${r.days} ngày`} />
            <Line label="Giai đoạn" value={`Ba tháng thứ ${r.trimester}`} />
            <Line label={r.daysLeft >= 0 ? "Còn lại" : "Quá ngày dự sinh"} value={`${Math.abs(r.daysLeft)} ngày`} />
            <div className="mt-3 border-t pt-2">
              {r.milestones.map((m) => <Line key={m.label} label={m.label} value={`${viDate(m.from)} – ${viDate(m.to)}`} />)}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Chọn ngày đầu kỳ kinh cuối để xem ngày dự sinh.</p>
        )}
      </section>
    </div>
  );
}

export function CycleCalculator() {
  const [lmp, setLmp] = useState("");
  const [cycle, setCycle] = useState("28");
  const [length, setLength] = useState("5");
  const today = todayVN();
  const date = parseDate(lmp);
  const rows = date ? cycles(date, today, num(cycle), num(length)) : null;

  return (
    <div className="space-y-4">
      <section className={`${card} grid gap-3 sm:grid-cols-3`}>
        <div>
          <Label htmlFor="lmp">Ngày đầu kỳ kinh gần nhất</Label>
          <Input id="lmp" type="date" value={lmp} max={toIso(today)} onChange={(e) => setLmp(e.target.value)} />
        </div>
        <Field id="cycle" label="Chu kỳ" value={cycle} onChange={setCycle} suffix="ngày" inputMode="numeric" />
        <Field id="length" label="Hành kinh" value={length} onChange={setLength} suffix="ngày" inputMode="numeric" />
      </section>
      {lmp && !rows && <p role="alert" className="text-sm text-destructive">Kiểm tra lại: ngày không ở tương lai, chu kỳ 20–45 ngày, hành kinh 1–10 ngày.</p>}
      {rows && (
        <section className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th className="py-1 pr-3 font-medium">Kỳ kinh</th><th className="py-1 pr-3 font-medium">Dễ thụ thai</th><th className="py-1 font-medium">Rụng trứng (ước tính)</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.period.getTime()} className="border-t">
                  <td className="py-2 pr-3">{viDate(r.period)} – {viDate(r.periodEnd)}</td>
                  <td className="py-2 pr-3">{viDate(r.fertileFrom)} – {viDate(r.fertileTo)}</td>
                  <td className="py-2">{viDate(r.ovulation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <Note>Dự đoán dựa trên chu kỳ đều, thực tế có thể lệch nhiều ngày. Không dùng làm biện pháp tránh thai. Số liệu bạn nhập không được lưu hay gửi đi đâu.</Note>
    </div>
  );
}

export function SleepCalculator() {
  const [mode, setMode] = useState<"wake" | "sleep">("wake");
  const [wake, setWake] = useState("06:30");
  const [bed, setBed] = useState("23:00");
  const value = mode === "wake" ? wake : bed;
  const at = parseClock(value);
  const now = () => {
    const d = new Date();
    setBed(formatClock(d.getHours() * 60 + d.getMinutes()));
  };

  return (
    <div className="space-y-4">
      <Tabs value={mode} onChange={setMode} items={[{ id: "wake", label: "Cần dậy lúc" }, { id: "sleep", label: "Đi ngủ lúc" }]} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          <div>
            <Label htmlFor="clock">{mode === "wake" ? "Giờ cần thức dậy" : "Giờ lên giường"}</Label>
            <Input id="clock" type="time" value={value} onChange={(e) => (mode === "wake" ? setWake : setBed)(e.target.value)} />
          </div>
          {mode === "sleep" && <Button type="button" variant="outline" onClick={now}>Ngủ ngay bây giờ</Button>}
          <Note>Một chu kỳ ngủ khoảng 90 phút, đã cộng {FALL_ASLEEP} phút để vào giấc. Thức dậy cuối chu kỳ thường đỡ mệt. Người lớn nên ngủ 7–9 tiếng.</Note>
        </section>
        <section className={card}>
          {at !== null ? (
            <>
              <p className="mb-2 text-sm text-muted-foreground">{mode === "wake" ? "Nên lên giường lúc" : "Nên đặt báo thức lúc"}</p>
              {sleepTimes(mode, at).map((t) => (
                <Line key={t.cycles} label={`${t.cycles} chu kỳ (ngủ ${t.hours.toLocaleString("vi-VN")} tiếng)`} value={<span className={`text-xl font-bold ${t.cycles >= 5 ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{t.time}</span>} />
              ))}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Chọn giờ để xem gợi ý.</p>
          )}
        </section>
      </div>
    </div>
  );
}
