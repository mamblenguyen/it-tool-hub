"use client";

import { useState } from "react";
import { paint, tiles, tripCost } from "./household";
import { card, Field, Line, Note, num, Tabs, vnd } from "./ui";

const n2 = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

export function TripCostCalculator() {
  const [km, setKm] = useState("120");
  const [rate, setRate] = useState("7");
  const [price, setPrice] = useState("20.000");
  const [extra, setExtra] = useState("0");
  const [people, setPeople] = useState("2");
  const r = tripCost(num(km), num(rate), num(price), num(extra) || 0, num(people));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${card} space-y-3`}>
        <Field id="km" label="Quãng đường (cả đi lẫn về)" value={km} onChange={setKm} suffix="km" />
        <div className="grid grid-cols-2 gap-3">
          <Field id="rate" label="Mức tiêu hao" value={rate} onChange={setRate} suffix="lít/100 km" />
          <Field id="price" label="Giá xăng dầu" value={price} onChange={setPrice} suffix="₫/lít" inputMode="numeric" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field id="extra" label="Phí cầu đường, gửi xe" value={extra} onChange={setExtra} suffix="₫" inputMode="numeric" />
          <Field id="people" label="Số người chia" value={people} onChange={setPeople} inputMode="numeric" />
        </div>
        <Note>Nhập giá xăng đang bán ở địa phương bạn. Mức tiêu hao thường gặp: xe máy khoảng 2 lít/100 km, ô tô con 6–9 lít/100 km.</Note>
        {!r && <p role="alert" className="text-sm text-destructive">Quãng đường, mức tiêu hao, giá phải lớn hơn 0 và số người là số nguyên từ 1.</p>}
      </section>
      <section className={card}>
        {r ? (
          <>
            <p className="text-sm text-muted-foreground">Tổng chi phí chuyến đi</p>
            <p className="mb-3 text-3xl font-bold">{vnd(r.total)}</p>
            <Line label="Nhiên liệu cần" value={`${n2(r.liters)} lít`} />
            <Line label="Tiền nhiên liệu" value={vnd(r.fuel)} />
            <Line label="Chi phí mỗi km" value={vnd(r.perKm)} />
            <Line label="Mỗi người góp" value={vnd(r.perPerson)} strong />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nhập đủ số liệu để xem chi phí.</p>
        )}
      </section>
    </div>
  );
}

export function MaterialCalculator() {
  const [tab, setTab] = useState<"tile" | "paint">("tile");
  const [length, setLength] = useState("5");
  const [width, setWidth] = useState("4");
  const [a, setA] = useState("60");
  const [b, setB] = useState("60");
  const [waste, setWaste] = useState("7");
  const [perBox, setPerBox] = useState("4");
  const [height, setHeight] = useState("3");
  const [openings, setOpenings] = useState("4");
  const [coats, setCoats] = useState("2");
  const [coverage, setCoverage] = useState("10");
  const [ceiling, setCeiling] = useState<"yes" | "no">("no");

  const t = tiles(num(length), num(width), num(a), num(b), num(waste) || 0, num(perBox) || 0);
  const p = paint({ length: num(length), width: num(width), height: num(height), openings: num(openings) || 0, coats: num(coats), coverage: num(coverage), ceiling: ceiling === "yes" });

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "tile", label: "Gạch lát nền" }, { id: "paint", label: "Sơn tường" }]} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-3`}>
          <div className="grid grid-cols-2 gap-3">
            <Field id="length" label="Phòng dài" value={length} onChange={setLength} suffix="m" />
            <Field id="width" label="Phòng rộng" value={width} onChange={setWidth} suffix="m" />
          </div>
          {tab === "tile" ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field id="a" label="Gạch dài" value={a} onChange={setA} suffix="cm" />
                <Field id="b" label="Gạch rộng" value={b} onChange={setB} suffix="cm" />
                <Field id="waste" label="Hao hụt" value={waste} onChange={setWaste} suffix="%" />
                <Field id="perbox" label="Số viên một hộp" value={perBox} onChange={setPerBox} inputMode="numeric" />
              </div>
              <Note>Lát thẳng thường hao 5–10%, lát chéo hoặc phòng nhiều góc nên để 10–15%.</Note>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field id="height" label="Tường cao" value={height} onChange={setHeight} suffix="m" />
                <Field id="openings" label="Diện tích cửa trừ ra" value={openings} onChange={setOpenings} suffix="m²" />
                <Field id="coats" label="Số lớp sơn phủ" value={coats} onChange={setCoats} inputMode="numeric" />
                <Field id="coverage" label="Độ phủ một lớp" value={coverage} onChange={setCoverage} suffix="m²/lít" />
              </div>
              <Tabs value={ceiling} onChange={setCeiling} items={[{ id: "no", label: "Chỉ tường" }, { id: "yes", label: "Tường và trần" }]} />
              <Note>Độ phủ ghi trên thùng sơn, thường 8–12 m²/lít. Sơn lót tính riêng.</Note>
            </>
          )}
        </section>
        <section className={card}>
          {tab === "tile" &&
            (t ? (
              <>
                <p className="text-sm text-muted-foreground">Số gạch cần mua</p>
                <p className="mb-3 text-3xl font-bold">{n2(t.count)} viên</p>
                <Line label="Diện tích sàn" value={`${n2(t.area)} m²`} />
                {t.boxes !== null && <Line label="Số hộp" value={`${n2(t.boxes)} hộp`} strong />}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nhập kích thước phòng và gạch.</p>
            ))}
          {tab === "paint" &&
            (p ? (
              <>
                <p className="text-sm text-muted-foreground">Lượng sơn phủ cần mua</p>
                <p className="mb-3 text-3xl font-bold">{n2(p.liters)} lít</p>
                <Line label="Diện tích sơn" value={`${n2(p.area)} m²`} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Kiểm tra lại kích thước; diện tích cửa phải nhỏ hơn diện tích tường.</p>
            ))}
        </section>
      </div>
    </div>
  );
}
