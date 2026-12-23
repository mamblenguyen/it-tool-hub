"use client";

import { useState } from "react";
import { createSyncedStore } from "@/core/synced-store";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { card } from "@/modules/calculators/ui";
import { toIso, todayVN, WEEKDAYS } from "@/modules/calculators/dates";
import { lastDays, newId, streak, toggleDay, type Habit } from "./logic";
import { useDoc } from "./use-doc";

const store = createSyncedStore({ tool: "thoi-quen", key: "habits", storageKey: "hub-thoi-quen" });
const valid = (h: Habit) => typeof h.name === "string" && Array.isArray(h.days);
const SUGGESTIONS = ["Uống đủ nước", "Tập thể dục 20 phút", "Đọc sách", "Ngủ trước 23 giờ", "Học ngoại ngữ"];

export function HabitsApp({ userId, saved }: { userId: string; saved: string | null }) {
  const { list, write, problem } = useDoc<Habit>(store, "habits", valid, userId, saved);
  const [name, setName] = useState("");
  const today = todayVN();
  const week = lastDays(today, 7);
  const month = lastDays(today, 30);

  const add = (value: string) => {
    const clean = value.trim().slice(0, 80);
    if (clean && list.length < 30 && write([...list, { id: newId(), name: clean, days: [] }])) setName("");
  };

  return (
    <div className="space-y-4">
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <form onSubmit={(e) => { e.preventDefault(); add(name); }} className={`${card} space-y-3`}>
        <div className="flex gap-2">
          <Input aria-label="Thói quen mới" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Thói quen muốn giữ" />
          <Button type="submit" disabled={!name.trim()}>Thêm</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.filter((s) => !list.some((h) => h.name === s)).map((s) => (
            <Button key={s} type="button" size="sm" variant="outline" onClick={() => add(s)}>+ {s}</Button>
          ))}
        </div>
      </form>
      {list.map((h) => {
        const done = new Set(h.days);
        const run = streak(h.days, today);
        return (
          <section key={h.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-semibold">{h.name}</h2>
                <p className="text-sm text-muted-foreground">{run > 0 ? `🔥 ${run} ngày liên tiếp · ` : ""}{month.filter((d) => done.has(d)).length}/30 ngày gần đây</p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => { if (confirm(`Xóa thói quen "${h.name}" và lịch sử của nó?`)) write(list.filter((x) => x.id !== h.id)); }}>Xóa</Button>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1 sm:max-w-md">
              {week.map((iso) => (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={done.has(iso)}
                  aria-label={`${h.name}, ngày ${iso}`}
                  onClick={() => write(list.map((x) => (x.id === h.id ? { ...x, days: toggleDay(x.days, iso) } : x)))}
                  className={`rounded-lg border py-2 text-center text-xs ${done.has(iso) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"} ${iso === toIso(today) ? "ring-2 ring-primary/50" : ""}`}
                >
                  <span className="block">{WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()].replace("Thứ ", "T.").replace("Chủ nhật", "CN")}</span>
                  <b className="text-sm">{Number(iso.slice(8))}</b>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {list.length === 0 && <p className="text-sm text-muted-foreground">Thêm một thói quen, mỗi ngày làm được thì bấm vào ô của ngày đó.</p>}
    </div>
  );
}
