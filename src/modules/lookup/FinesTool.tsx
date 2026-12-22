"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { Badge } from "@/components/ui/form";
import { card, Note, Tabs, vnd } from "@/modules/calculators/ui";
import { FINES, FINES_UPDATED, type Vehicle } from "./fines";
import { fold } from "./wards";

export function FinesTool() {
  const [vehicle, setVehicle] = useState<Vehicle>("bike");
  const [query, setQuery] = useState("");
  const words = fold(query).split(" ").filter(Boolean);
  const rows = FINES.filter((f) => f.vehicle === vehicle && words.every((w) => fold(`${f.topic} ${f.title}`).includes(w)));
  const topics = [...new Set(rows.map((r) => r.topic))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Tabs value={vehicle} onChange={setVehicle} items={[{ id: "bike", label: "Xe máy" }, { id: "car", label: "Ô tô" }]} />
        <div className="min-w-56 flex-1">
          <Label htmlFor="q">Tìm lỗi</Label>
          <Input id="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="đèn đỏ, mũ bảo hiểm, nồng độ cồn…" />
        </div>
      </div>
      {topics.length === 0 && <p className="text-sm text-muted-foreground">Không thấy lỗi nào khớp. Công cụ chỉ liệt kê các lỗi thường gặp.</p>}
      {topics.map((topic) => (
        <section key={topic} className={card}>
          <h2 className="mb-1 font-semibold">{topic}</h2>
          <ul className="divide-y">
            {rows.filter((r) => r.topic === topic).map((r) => (
              <li key={r.title} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 flex-1 basis-64">
                  {r.title}
                  <span className="block text-xs text-muted-foreground">{r.ref}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold">{r.warning ? "Cảnh cáo" : `${vnd(r.min)} – ${vnd(r.max)}`}</span>
                  {r.points && <Badge tone="amber">Trừ {r.points} điểm</Badge>}
                  {r.ban && <Badge tone="red">{r.ban}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Note>Theo Nghị định 168/2024/NĐ-CP, đã tính sửa đổi của Nghị định 238/2026/NĐ-CP (hiệu lực 15/8/2026), cập nhật {FINES_UPDATED}. Mức phạt cho cá nhân; lỗi gây tai nạn hoặc tình tiết khác có thể bị xử phạt nặng hơn. Chỉ để tham khảo.</Note>
    </div>
  );
}
