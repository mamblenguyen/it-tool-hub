"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { gpa, LETTERS, neededNext, rank, type Course } from "./gpa";
import { card, Field, Line, Note, num, Tabs } from "./ui";

type Row = Course & { id: number; name: string };

const start = (): Row[] => [
  { id: 1, name: "", credits: 3, score: "" },
  { id: 2, name: "", credits: 3, score: "" },
  { id: 3, name: "", credits: 2, score: "" },
];

export function GpaCalculator() {
  const [mode, setMode] = useState<"ten" | "letter">("ten");
  const [rows, setRows] = useState<Row[]>(start);
  const [nextId, setNextId] = useState(4);
  const [curGpa, setCurGpa] = useState("");
  const [curCredits, setCurCredits] = useState("");
  const [nextCredits, setNextCredits] = useState("15");
  const [target, setTarget] = useState("3,2");

  const res = gpa(rows, mode);
  const patch = (id: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const changeMode = (m: "ten" | "letter") => {
    setMode(m);
    setRows((rs) => rs.map((r) => ({ ...r, score: "" })));
  };

  const cg = num(curGpa);
  const cc = num(curCredits);
  const nc = num(nextCredits);
  const tg = num(target);
  const ready = Number.isFinite(cg) && cg >= 0 && cg <= 4 && Number.isFinite(cc) && cc >= 0 && Number.isFinite(nc) && nc > 0 && Number.isFinite(tg) && tg > 0 && tg <= 4;
  const need = ready ? neededNext(cg, cc, nc, tg) : null;

  return (
    <div className="space-y-4">
      <Tabs value={mode} onChange={changeMode} items={[{ id: "ten", label: "Nhập điểm hệ 10" }, { id: "letter", label: "Nhập điểm chữ (A, B+...)" }]} />
      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <section className={`${card} space-y-2`}>
          <div className="grid grid-cols-[1fr_80px_100px_36px] gap-2 text-xs font-medium text-muted-foreground">
            <span>Môn học (không bắt buộc)</span><span>Tín chỉ</span><span>{mode === "ten" ? "Điểm /10" : "Điểm chữ"}</span><span />
          </div>
          {rows.map((r, i) => (
            <div key={r.id} className="grid grid-cols-[1fr_80px_100px_36px] items-center gap-2">
              <Input aria-label={`Tên môn ${i + 1}`} value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} placeholder={`Môn ${i + 1}`} />
              <Input aria-label={`Số tín chỉ môn ${i + 1}`} inputMode="numeric" value={r.credits || ""} onChange={(e) => patch(r.id, { credits: Math.min(30, Math.max(0, Math.trunc(num(e.target.value)) || 0)) })} />
              {mode === "ten" ? (
                <Input aria-label={`Điểm môn ${i + 1}`} inputMode="decimal" value={r.score} onChange={(e) => patch(r.id, { score: e.target.value })} placeholder="8,5" />
              ) : (
                <Select aria-label={`Điểm chữ môn ${i + 1}`} value={r.score} onChange={(e) => patch(r.id, { score: e.target.value })}>
                  <option value="">—</option>
                  {LETTERS.map((l) => <option key={l} value={l}>{l}</option>)}
                </Select>
              )}
              <button type="button" aria-label={`Xóa môn ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="size-4" /></button>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" disabled={rows.length >= 40} onClick={() => { setRows((rs) => [...rs, { id: nextId, name: "", credits: 3, score: "" }]); setNextId(nextId + 1); }}>+ Thêm môn</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRows(start())}>Làm lại</Button>
          </div>
          <Note>Quy đổi hệ 10 sang hệ 4: A 8,5–10 = 4,0 · B+ 8,0–8,4 = 3,5 · B 7,0–7,9 = 3,0 · C+ 6,5–6,9 = 2,5 · C 5,5–6,4 = 2,0 · D+ 5,0–5,4 = 1,5 · D 4,0–4,9 = 1,0 · dưới 4,0 = F. Mỗi trường có thể quy định khác, kết quả chỉ để tham khảo.</Note>
        </section>

        <section className={card}>
          {res ? (
            <>
              <p className="text-sm text-muted-foreground">Điểm trung bình (hệ 4)</p>
              <p className="text-4xl font-bold">{res.gpa4.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</p>
              <p className="mb-3 text-lg font-semibold">{res.rank}</p>
              {res.avg10 !== null && <Line label="Trung bình hệ 10" value={res.avg10.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} />}
              <Line label="Tổng tín chỉ" value={res.credits} />
              <Line label="Số môn đã tính" value={res.counted} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Nhập tín chỉ và điểm của ít nhất một môn.</p>
          )}
        </section>
      </div>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Học kỳ tới cần đạt bao nhiêu?</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="cg" label="GPA tích lũy hiện tại (hệ 4)" value={curGpa} onChange={setCurGpa} />
          <Field id="cc" label="Tín chỉ đã tích lũy" value={curCredits} onChange={setCurCredits} inputMode="numeric" />
          <Field id="nc" label="Tín chỉ học kỳ tới" value={nextCredits} onChange={setNextCredits} inputMode="numeric" />
          <Field id="tg" label="GPA mong muốn" value={target} onChange={setTarget} />
        </div>
        {ready && need !== null && <p className="text-sm">Học kỳ tới cần đạt trung bình <b>{need.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</b> (hệ 4), mức {rank(need)}.</p>}
        {ready && need === null && <p className="text-sm text-destructive">Không thể đạt mục tiêu này chỉ trong học kỳ tới (cần trên 4,0).</p>}
        {!ready && <Note>Nhập đủ bốn ô để xem điểm cần đạt.</Note>}
      </section>
    </div>
  );
}
